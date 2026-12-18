USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachGroupWarnings`;
DELIMITER $$
CREATE PROCEDURE `CoachGroupWarnings`(
    IN _UserID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED
)
MyProc:BEGIN
    -- THE WARNINGS ON A GROUP'S PAGE (PLAN §4.12 step 2 "on the group's page ... to the secretary"; task 21): the coach
    -- register's warnings of this group (CoachWarningsFill) for THE PRESIDENT AND THE SECRETARY; anybody else with a role in
    -- the club gets `CanSee 0` and no row (no error: the roster shows nothing). Codes: 117881 no such group of a club of yours.
    -- Sets: my { CanSee }, warnings [{ Kind, UserID, Name, Surname, DaysLeft, Unknown }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT g.`ClubID` INTO myclub FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID LIMIT 1;
    CALL `ClubAccessGet`(IFNULL(myclub, 0), _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF IFNULL(myclub, 0) = 0 OR myrole = 0 THEN
        SELECT 117881 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 'my' AS _set, 0 AS `CanSee`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `CoachWarningsFill`(myclub, NULL);
    SELECT 'my' AS _set, 1 AS `CanSee`;
    SELECT 'warnings' AS _set, w.`Kind`, w.`UserID`, u.`Name`, u.`Surname`, w.`DaysLeft`, w.`Unknown`
        FROM `tmpCoachWarnings` w INNER JOIN `Users` u ON u.`UserID` = w.`UserID`
        WHERE w.`GroupID` = _GroupID
        ORDER BY FIELD(w.`Kind`, 'noCheck', 'level1Alone', 'notInRegister', 'licence'), u.`Surname`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
