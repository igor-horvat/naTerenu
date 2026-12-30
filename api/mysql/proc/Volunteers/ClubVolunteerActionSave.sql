USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerActionSave`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerActionSave`(
    IN _UserID       INT UNSIGNED,
    IN _ClubID       INT UNSIGNED,
    IN _ActionID     INT UNSIGNED,      -- 0 = a new action
    IN _Title        VARCHAR(120),
    IN _What         VARCHAR(1000),
    IN _Expected     VARCHAR(500),
    IN _Place        VARCHAR(200),
    IN _StartsOn     DATE,
    IN _StartTime    TIME,              -- the daily window in Zagreb's wall-clock time; both or neither
    IN _EndsOn       DATE,
    IN _EndTime      TIME,
    IN _Needed       SMALLINT UNSIGNED,
    IN _LeaderUserID INT UNSIGNED,      -- 0 / NULL = the board leads
    IN _LongTerm     TINYINT UNSIGNED,
    IN _WithChildren TINYINT UNSIGNED,
    IN _Abroad       TINYINT UNSIGNED,
    IN _AbroadRegion VARCHAR(10),       -- eu | europe | africa | asia | other (abroad only)
    IN _Accompanied  TINYINT UNSIGNED,  -- an adult of the club goes with minors (abroad)
    IN _HigherRisk   TINYINT UNSIGNED,
    IN _Educational  TINYINT UNSIGNED,
    IN _EduBasis     VARCHAR(300),
    IN _Service      VARCHAR(15)        -- administrative | intellectual | social | physical | other
)
MyProc:BEGIN
    -- AN ACTION, NEW OR CHANGED (PLAN §4.28 step 1; task 83): the president or the secretary (VolunteerBoardAccess write).
    --   the fields          118306: the title 3-120, the days (the end not before the start, at most two years, the start at most a
    --                       year back), both times or none (the end after the start), Needed 0-999, a region only abroad, the kind
    --                       of service
    --   educational         118316 its basis (5-300) and its daily times; 118315 the times inside 06:00-23:00 (čl. 13(3))
    --   the leader          118317 an account the club knows (ClubPeopleFill)
    --   a change            118302 not this club's action; 118304 a cancelled one stays as it is; 118318 a minor already on it would
    --                       be refused by the new facts (VolunteerAgeCheck: take them off first); 118307 with children now, and an
    --                       accepted volunteer has no clear, current check (VolunteerChildWorkOk); 118308 ... or no account
    -- POST /clubs/:id/volunteers/actions, PUT /volunteer-actions/:id. Audited by the controller (volunteers.action-save).
    -- Codes: 117001 | 118301 | 117401 | 117003 | 117004 | the above | 117010. Sets: action { ActionID, ClubID }.
    DECLARE mycode, myage, myagecode INT DEFAULT 0;
    DECLARE myboard, mymoney, myok, myacct TINYINT UNSIGNED DEFAULT 0;
    DECLARE myid, myvol, mysignup INT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mybyname, myleadername VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mytitle VARCHAR(120) DEFAULT TRIM(IFNULL(_Title, ''));
    DECLARE mydone INT DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT s.`SignupID`, s.`VolunteerID` FROM `VolunteerSignups` s WHERE s.`ActionID` = myid AND s.`Status` IN ('signed', 'accepted');
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerActionSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `VolunteerBoardAccess`(_UserID, _ClubID, 1, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ActionID, 0) > 0 THEN
        SELECT a.`ActionID`, a.`Status` INTO myid, mystatus FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID AND a.`ClubID` = _ClubID LIMIT 1;
        SET mydone = 0;
        IF IFNULL(myid, 0) = 0 THEN
            SELECT 118302 AS exit_code; LEAVE MyProc;
        END IF;
        IF mystatus = 'cancelled' THEN
            SELECT 118304 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF CHAR_LENGTH(mytitle) < 3 OR _StartsOn IS NULL OR _EndsOn IS NULL OR _EndsOn < _StartsOn OR _EndsOn > _StartsOn + INTERVAL 2 YEAR
       OR (IFNULL(_ActionID, 0) = 0 AND _StartsOn < mytoday - INTERVAL 1 YEAR)
       OR ((_StartTime IS NULL) <> (_EndTime IS NULL)) OR (_StartTime IS NOT NULL AND _EndTime <= _StartTime)
       OR IFNULL(_Needed, 0) > 999
       OR (IFNULL(_Abroad, 0) = 1 AND IFNULL(_AbroadRegion, '') NOT IN ('eu', 'europe', 'africa', 'asia', 'other'))
       OR IFNULL(_Service, '') NOT IN ('administrative', 'intellectual', 'social', 'physical', 'other') THEN
        SELECT 118306 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Educational, 0) = 1 AND (CHAR_LENGTH(TRIM(IFNULL(_EduBasis, ''))) < 5 OR _StartTime IS NULL) THEN
        SELECT 118316 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Educational, 0) = 1 AND (_StartTime < '06:00:00' OR _EndTime > '23:00:00') THEN
        SELECT 118315 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_LeaderUserID, 0) > 0 THEN
        CALL `ClubPeopleFill`(_ClubID);
        IF NOT EXISTS (SELECT 1 FROM `tmpClubPeople` t WHERE t.`UserID` = _LeaderUserID) THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
            SELECT 118317 AS exit_code; LEAVE MyProc;
        END IF;
        DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myleadername FROM `Users` u WHERE u.`UserID` = _LeaderUserID LIMIT 1;
        SET mydone = 0;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SET mydone = 0;
    START TRANSACTION;
    IF myid = 0 THEN
        INSERT INTO `VolunteerActions` (`ClubID`, `Title`, `What`, `Expected`, `Place`, `StartsOn`, `StartTime`, `EndsOn`, `EndTime`, `Needed`,
                `LeaderUserID`, `LeaderName`, `LongTerm`, `WithChildren`, `Abroad`, `AbroadRegion`, `MinorsAccompanied`, `HigherRisk`,
                `Educational`, `EduBasis`, `Service`, `Status`, `CreatedByUserID`, `CreatedByName`)
            VALUES (_ClubID, mytitle, LEFT(TRIM(IFNULL(_What, '')), 1000), LEFT(TRIM(IFNULL(_Expected, '')), 500), LEFT(TRIM(IFNULL(_Place, '')), 200),
                _StartsOn, _StartTime, _EndsOn, _EndTime, IFNULL(_Needed, 0), NULLIF(IFNULL(_LeaderUserID, 0), 0), IFNULL(myleadername, ''),
                IF(_LongTerm = 1, 1, 0), IF(_WithChildren = 1, 1, 0), IF(_Abroad = 1, 1, 0), IF(_Abroad = 1, _AbroadRegion, ''),
                IF(_Abroad = 1 AND _Accompanied = 1, 1, 0), IF(_HigherRisk = 1, 1, 0), IF(_Educational = 1, 1, 0),
                IF(_Educational = 1, LEFT(TRIM(IFNULL(_EduBasis, '')), 300), ''), _Service, 'open', _UserID, IFNULL(mybyname, ''));
        SET myid = LAST_INSERT_ID();
    ELSE
        SELECT a.`ActionID` INTO myid FROM `VolunteerActions` a WHERE a.`ActionID` = myid FOR UPDATE;
        UPDATE `VolunteerActions` a SET
            a.`Title` = mytitle, a.`What` = LEFT(TRIM(IFNULL(_What, '')), 1000), a.`Expected` = LEFT(TRIM(IFNULL(_Expected, '')), 500),
            a.`Place` = LEFT(TRIM(IFNULL(_Place, '')), 200), a.`StartsOn` = _StartsOn, a.`StartTime` = _StartTime, a.`EndsOn` = _EndsOn,
            a.`EndTime` = _EndTime, a.`Needed` = IFNULL(_Needed, 0), a.`LeaderUserID` = NULLIF(IFNULL(_LeaderUserID, 0), 0),
            a.`LeaderName` = IFNULL(myleadername, ''), a.`LongTerm` = IF(_LongTerm = 1, 1, 0), a.`WithChildren` = IF(_WithChildren = 1, 1, 0),
            a.`Abroad` = IF(_Abroad = 1, 1, 0), a.`AbroadRegion` = IF(_Abroad = 1, _AbroadRegion, ''),
            a.`MinorsAccompanied` = IF(_Abroad = 1 AND _Accompanied = 1, 1, 0), a.`HigherRisk` = IF(_HigherRisk = 1, 1, 0),
            a.`Educational` = IF(_Educational = 1, 1, 0), a.`EduBasis` = IF(_Educational = 1, LEFT(TRIM(IFNULL(_EduBasis, '')), 300), ''),
            a.`Service` = _Service, a.`ChangedByUserID` = _UserID, a.`ChangedByName` = IFNULL(mybyname, ''), a.`ChangedAt` = UTC_TIMESTAMP()
            WHERE a.`ActionID` = myid;
        -- every volunteer on it still passes the new facts
        SET mydone = 0;
        OPEN mycur;
        myloop: LOOP
            FETCH mycur INTO mysignup, myvol;
            IF mydone = 1 THEN
                LEAVE myloop;
            END IF;
            CALL `VolunteerAgeCheck`(myvol, myid, myagecode, myage);
            SET mydone = 0;
            IF myagecode <> 0 THEN
                SET mycode = 118318;
                LEAVE myloop;
            END IF;
            IF _WithChildren = 1 AND EXISTS (SELECT 1 FROM `VolunteerSignups` s WHERE s.`SignupID` = mysignup AND s.`Status` = 'accepted') THEN
                CALL `VolunteerChildWorkOk`(_ClubID, myvol, GREATEST(_StartsOn, mytoday), myok, myacct);
                SET mydone = 0;
                IF myacct = 0 THEN
                    SET mycode = 118308;
                    LEAVE myloop;
                END IF;
                IF myok = 0 THEN
                    SET mycode = 118307;
                    LEAVE myloop;
                END IF;
            END IF;
        END LOOP;
        CLOSE mycur;
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    COMMIT;
    SELECT 'action' AS _set, myid AS `ActionID`, _ClubID AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
