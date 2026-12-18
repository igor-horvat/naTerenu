USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolClassmateDelete`;
DELIMITER $$
CREATE PROCEDURE `SchoolClassmateDelete`(
    IN _ClassmateID INT UNSIGNED,
    IN _UserID    INT UNSIGNED
)
MyProc:BEGIN
    -- Remove a classmate (and their parents' rows, cascade) from the class. Whoever may
    -- change the class. Never gated. DB 39: nobody is removed from People -- a linked
    -- classmate or parent stays there as they were.
    --
    -- Exit codes: 0 ok | 103001 not a member | 105202 not yours to change
    --   | 105205 no such classmate.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myclass   INT UNSIGNED DEFAULT 0;

    SELECT sc.`ClassID` INTO myclass FROM `SchoolClassmates` sc WHERE sc.`ClassmateID` = _ClassmateID LIMIT 1;
    CALL `SchoolClassAccess`(myclass, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = 105205;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mycanedit = 0 THEN
        SET mycode = 105202;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DELETE FROM `SchoolClassmates` WHERE `ClassmateID` = _ClassmateID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
