USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubGroupSave`;
DELIMITER $$
CREATE PROCEDURE `ClubGroupSave`(
    IN _UserID          INT UNSIGNED,
    IN _ClubID          INT UNSIGNED,
    IN _GroupID         INT UNSIGNED,     -- 0 = a new one
    IN _SeasonID        INT UNSIGNED,     -- a new group's season; 0 = the current one (a group never changes its season)
    IN _SectionID       INT UNSIGNED,
    IN _Name            VARCHAR(60),
    IN _BornFrom        DATE,             -- the age limits by birth date; NULL = none
    IN _BornTo          DATE,
    IN _PlaceID         INT UNSIGNED,     -- 0 = no place
    IN _TakesNewMembers TINYINT UNSIGNED,
    IN _Active          TINYINT UNSIGNED
)
MyProc:BEGIN
    -- A GROUP of the club (PLAN §4.1 step 1, §6 `Group`): name, sport, born from-to, the place,
    -- "takes new members". THE PRESIDENT OR THE SECRETARY. A new group is its own GroupKey (the tie
    -- across seasons: "Nova sezona" copies the row with the same key). Its coaches are
    -- ClubGroupCoachesSet. A group is switched off, never deleted -- and not while members are in it.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117010 | 117019 no such group / season / sport /
    --        place of this club | 117508 no name, or born-from after born-to | 117509 that name is
    --        in the season | 117510 the club has no season yet | 117517 members are in the group.
    -- Sets: group { GroupID, SeasonID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 60);
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_GroupID, 0);
    DECLARE myseason INT UNSIGNED DEFAULT IFNULL(_SeasonID, 0);
    DECLARE myplace INT UNSIGNED DEFAULT NULLIF(IFNULL(_PlaceID, 0), 0);
    DECLARE myactive TINYINT UNSIGNED DEFAULT IF(IFNULL(_Active, 1) = 0, 0, 1);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubGroupSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myname = '' OR (_BornFrom IS NOT NULL AND _BornTo IS NOT NULL AND _BornFrom > _BornTo) THEN
        SELECT 117508 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 THEN
        SET myseason = 0;
        SELECT g.`SeasonID` INTO myseason FROM `ClubGroups` g WHERE g.`GroupID` = myid AND g.`ClubID` = _ClubID LIMIT 1;
        IF IFNULL(myseason, 0) = 0 THEN
            SELECT 117019 AS exit_code; LEAVE MyProc;
        END IF;
    ELSEIF myseason = 0 THEN
        SELECT s.`SeasonID` INTO myseason FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`IsCurrent` = 1 LIMIT 1;
        IF IFNULL(myseason, 0) = 0 THEN
            SELECT 117510 AS exit_code; LEAVE MyProc;
        END IF;
    ELSEIF NOT EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`SeasonID` = myseason AND s.`ClubID` = _ClubID) THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `Sections` s WHERE s.`SectionID` = _SectionID AND s.`ClubID` = _ClubID)
       OR (myplace IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = myplace AND p.`ClubID` = _ClubID)) THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `ClubGroups` g WHERE g.`SeasonID` = myseason AND g.`Name` = myname AND g.`GroupID` <> myid) THEN
        SELECT 117509 AS exit_code; LEAVE MyProc;
    END IF;
    IF myid > 0 AND myactive = 0 AND EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`GroupID` = myid AND mg.`ToDate` IS NULL) THEN
        SELECT 117517 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myid = 0 THEN
        INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`, `BornFrom`, `BornTo`, `PlaceID`, `TakesNewMembers`, `Active`)
            VALUES (_ClubID, myseason, _SectionID, myname, _BornFrom, _BornTo, myplace, IF(IFNULL(_TakesNewMembers, 0) = 1, 1, 0), myactive);
        SET myid = LAST_INSERT_ID();
        UPDATE `ClubGroups` SET `GroupKey` = myid WHERE `GroupID` = myid;
    ELSE
        UPDATE `ClubGroups` SET `SectionID` = _SectionID, `Name` = myname, `BornFrom` = _BornFrom, `BornTo` = _BornTo, `PlaceID` = myplace,
            `TakesNewMembers` = IF(IFNULL(_TakesNewMembers, 0) = 1, 1, 0), `Active` = myactive
            WHERE `GroupID` = myid AND `ClubID` = _ClubID;
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(_ClubID);
    COMMIT;
    SELECT 'group' AS _set, myid AS `GroupID`, myseason AS `SeasonID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
