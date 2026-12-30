USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderSave`;
DELIMITER $$
CREATE PROCEDURE `LadderSave`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _LadderID    INT UNSIGNED,       -- 0 = a new ladder
    IN _SectionID   INT UNSIGNED,       -- the sport: a racket section of the club
    IN _Name        VARCHAR(60),
    IN _JoinScope   VARCHAR(10),        -- 'all' | 'groups'
    IN _GroupIDs    JSON,               -- [12, 13] with 'groups'
    IN _RangeUp     INT,
    IN _AnswerDays  INT,
    IN _PlayDays    INT,
    IN _Unanswered  VARCHAR(10),        -- 'loss' | 'nothing'
    IN _SafeDays    INT,
    IN _DropPlaces  INT,                -- 0 = no drop for inactivity
    IN _DropDays    INT,
    IN _Status      VARCHAR(10)         -- 'open' | 'closed'
)
MyProc:BEGIN
    -- A LADDER, NEW OR CHANGED (PLAN §4.20 step 1; task 73): srv's Rang-liste and the app's Klub › Rang-liste. WHO: the president or
    -- the secretary (117002), then ClubWriteCheck (setup is fine: the board prepares it), then the feature 'ladder' (118035-118037).
    -- THE VALUES (118104; ladderRules.ts ladderRefusal, the same order and limits): a name 2-60; who may join, every member or the
    -- members of 1-20 chosen groups of the club; RangeUp 1-10, AnswerDays 1-30, PlayDays 1-60, Unanswered loss | nothing, SafeDays
    -- 0-60, DropPlaces 0-10 (0 = off) after DropDays 7-365; the section a racket section of the club (118105). A change of the rules
    -- holds from now on (a challenge made keeps its days); closing takes no new players or challenges, the live ones play on.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118104 | 118105 | 118109 no such ladder of the club.
    -- Sets: ladder { LadderID, ClubID, Created }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(60) DEFAULT TRIM(IFNULL(_Name, ''));
    DECLARE myladder INT UNSIGNED DEFAULT IFNULL(_LadderID, 0);
    DECLARE myngroups, mygood INT DEFAULT 0;
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _GroupIDs IS NOT NULL AND JSON_TYPE(_GroupIDs) <> 'ARRAY' THEN
        SELECT 118104 AS exit_code; LEAVE MyProc;
    END IF;
    SET myngroups = IF(_GroupIDs IS NULL, 0, JSON_LENGTH(_GroupIDs));
    IF CHAR_LENGTH(myname) < 2 OR CHAR_LENGTH(myname) > 60
       OR IFNULL(_JoinScope, '') NOT IN ('all', 'groups')
       OR (_JoinScope = 'groups' AND (myngroups = 0 OR myngroups > 20))
       OR IFNULL(_RangeUp, 0) NOT BETWEEN 1 AND 10 OR IFNULL(_AnswerDays, 0) NOT BETWEEN 1 AND 30 OR IFNULL(_PlayDays, 0) NOT BETWEEN 1 AND 60
       OR IFNULL(_Unanswered, '') NOT IN ('loss', 'nothing')
       OR IFNULL(_SafeDays, -1) NOT BETWEEN 0 AND 60 OR IFNULL(_DropPlaces, -1) NOT BETWEEN 0 AND 10 OR IFNULL(_DropDays, 0) NOT BETWEEN 7 AND 365
       OR IFNULL(_Status, '') NOT IN ('open', 'closed') THEN
        SELECT 118104 AS exit_code; LEAVE MyProc;
    END IF;
    IF _JoinScope = 'groups' THEN
        SELECT COUNT(DISTINCT g.`GroupID`) INTO mygood
            FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`gid` INT UNSIGNED PATH '$' NULL ON ERROR)) j
            INNER JOIN `ClubGroups` g ON g.`GroupID` = j.`gid` AND g.`ClubID` = _ClubID;
        IF mygood <> myngroups THEN
            SELECT 118104 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `Sections` s INNER JOIN `Sports` sp ON sp.`SportID` = s.`SportID`
                   WHERE s.`SectionID` = IFNULL(_SectionID, 0) AND s.`ClubID` = _ClubID AND s.`Active` = 1 AND sp.`Kind` = 'racket') THEN
        SELECT 118105 AS exit_code; LEAVE MyProc;
    END IF;
    IF myladder > 0 AND NOT EXISTS (SELECT 1 FROM `Ladders` l WHERE l.`LadderID` = myladder AND l.`ClubID` = _ClubID) THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myladder = 0 THEN
        INSERT INTO `Ladders` (`ClubID`, `SectionID`, `Name`, `Format`, `JoinScope`, `RangeUp`, `AnswerDays`, `PlayDays`, `Unanswered`, `SafeDays`,
                `DropPlaces`, `DropDays`, `Status`, `CreatedByUserID`, `UpdatedByUserID`)
            VALUES (_ClubID, _SectionID, myname, 'singles', _JoinScope, _RangeUp, _AnswerDays, _PlayDays, _Unanswered, _SafeDays, _DropPlaces, _DropDays,
                _Status, _UserID, _UserID);
        SET myladder = LAST_INSERT_ID(), mycreated = 1;
    ELSE
        UPDATE `Ladders` SET `SectionID` = _SectionID, `Name` = myname, `JoinScope` = _JoinScope, `RangeUp` = _RangeUp, `AnswerDays` = _AnswerDays,
                `PlayDays` = _PlayDays, `Unanswered` = _Unanswered, `SafeDays` = _SafeDays, `DropPlaces` = _DropPlaces, `DropDays` = _DropDays,
                `Status` = _Status, `UpdatedByUserID` = _UserID
            WHERE `LadderID` = myladder;
    END IF;
    DELETE FROM `LadderGroups` WHERE `LadderID` = myladder;
    IF _JoinScope = 'groups' THEN
        INSERT IGNORE INTO `LadderGroups` (`LadderID`, `GroupID`)
            SELECT myladder, j.`gid` FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`gid` INT UNSIGNED PATH '$' NULL ON ERROR)) j WHERE j.`gid` IS NOT NULL;
    END IF;
    COMMIT;
    SELECT 'ladder' AS _set, myladder AS `LadderID`, _ClubID AS `ClubID`, mycreated AS `Created`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
