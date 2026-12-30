USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentSave`;
DELIMITER $$
CREATE PROCEDURE `TournamentSave`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _TournamentID  INT UNSIGNED,     -- 0 = a new one
    IN _SectionID     INT UNSIGNED,     -- a racket section of the club: the tournament's sport
    IN _Name          VARCHAR(80),
    IN _StartDate     DATE,
    IN _EndDate       DATE,
    IN _MatchMinutes  SMALLINT UNSIGNED, -- how long a match holds its court in the order of play (30-240, by 15)
    IN _Note          VARCHAR(300),
    IN _Status        VARCHAR(10)       -- 'draft' (the staff's only) | 'published' | 'finished' | 'cancelled'
)
MyProc:BEGIN
    -- A TOURNAMENT, NEW OR CHANGED (PLAN §4.21 step 1; task 74): srv's Turniri. WHO: the president or the secretary (117002), then
    -- ClubWriteCheck (setup is fine: the board prepares it), then the feature 'tournaments' (118035-118037). THE VALUES (118126;
    -- tournamentRules.ts tournamentRefusal, the same order and limits): a name 2-80, the days in order and at most 31 of them, not over
    -- before today for a new one, MatchMinutes 30-240 by 15, a note up to 300; the section a racket section of the club (118127).
    -- 'published' shows it to the club's members (they enter its open events); back to 'draft' only with no entry (118131);
    -- 'cancelled' cancels every event still to play (TournamentEventCancelDo: the fees back, the courts freed).
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118126 | 118127 | 118128 no such tournament of the club | 118131.
    -- Sets: tournament { TournamentID, ClubID, Created }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(80) DEFAULT TRIM(IFNULL(_Name, ''));
    DECLARE mynote VARCHAR(300) DEFAULT TRIM(IFNULL(_Note, ''));
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_TournamentID, 0);
    DECLARE myold VARCHAR(10) DEFAULT NULL;
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE myevent, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myname) < 2 OR CHAR_LENGTH(myname) > 80
       OR _StartDate IS NULL OR _EndDate IS NULL OR _EndDate < _StartDate OR DATEDIFF(_EndDate, _StartDate) > 30
       OR (myid = 0 AND _EndDate < mytoday)
       OR IFNULL(_MatchMinutes, 0) NOT BETWEEN 30 AND 240 OR _MatchMinutes MOD 15 <> 0
       OR CHAR_LENGTH(mynote) > 300
       OR IFNULL(_Status, '') NOT IN ('draft', 'published', 'finished', 'cancelled') THEN
        SELECT 118126 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
                   WHERE s.`SectionID` = IFNULL(_SectionID, 0) AND s.`ClubID` = _ClubID AND s.`Active` = 1 AND sp.`Kind` = 'racket') THEN
        SELECT 118127 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 THEN
        SELECT t.`Status` INTO myold FROM `Tournaments` t WHERE t.`TournamentID` = myid AND t.`ClubID` = _ClubID;
        IF myold IS NULL THEN
            SELECT 118128 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    IF myid = 0 THEN
        INSERT INTO `Tournaments` (`ClubID`, `SectionID`, `Name`, `StartDate`, `EndDate`, `MatchMinutes`, `Note`, `Status`, `CreatedByUserID`, `UpdatedByUserID`)
            VALUES (_ClubID, _SectionID, myname, _StartDate, _EndDate, _MatchMinutes, mynote, _Status, _UserID, _UserID);
        SET myid = LAST_INSERT_ID(), mycreated = 1;
    ELSE
        SELECT t.`TournamentID`, t.`Status` INTO mylock, myold FROM `Tournaments` t WHERE t.`TournamentID` = myid FOR UPDATE;
        IF _Status = 'draft' AND myold <> 'draft'
           AND EXISTS (SELECT 1 FROM `TournamentEntries` e WHERE e.`TournamentID` = myid) THEN
            ROLLBACK;
            SELECT 118131 AS exit_code; LEAVE MyProc;
        END IF;
        UPDATE `Tournaments` SET `SectionID` = _SectionID, `Name` = myname, `StartDate` = _StartDate, `EndDate` = _EndDate,
                `MatchMinutes` = _MatchMinutes, `Note` = mynote, `Status` = _Status, `UpdatedByUserID` = _UserID
            WHERE `TournamentID` = myid;
        IF _Status = 'cancelled' AND myold <> 'cancelled' THEN
            SET myevent = IFNULL((SELECT MIN(e.`TournamentEventID`) FROM `TournamentEvents` e
                                  WHERE e.`TournamentID` = myid AND e.`Status` NOT IN ('finished', 'cancelled')), 0);
            WHILE myevent > 0 DO
                CALL `TournamentEventCancelDo`(myevent, _UserID, IFNULL(mybyname, ''));
                SET myevent = IFNULL((SELECT MIN(e.`TournamentEventID`) FROM `TournamentEvents` e
                                      WHERE e.`TournamentID` = myid AND e.`TournamentEventID` > myevent
                                        AND e.`Status` NOT IN ('finished', 'cancelled')), 0);
            END WHILE;
        END IF;
    END IF;
    COMMIT;
    SELECT 'tournament' AS _set, myid AS `TournamentID`, _ClubID AS `ClubID`, mycreated AS `Created`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
