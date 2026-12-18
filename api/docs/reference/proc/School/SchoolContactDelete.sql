USE `weAndMe`;
DROP PROCEDURE IF EXISTS `SchoolContactDelete`;
DELIMITER $$
CREATE PROCEDURE `SchoolContactDelete`(
    IN _ContactID INT UNSIGNED,
    IN _UserID    INT UNSIGNED
)
MyProc:BEGIN
    -- Remove a contact from its class. Whoever may change the class. Never gated.
    --
    -- Exit codes: 0 ok | 103001 not a member | 105202 not yours to change
    --   | 105204 no such contact.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE myclass   INT UNSIGNED DEFAULT 0;

    SELECT sc.`ClassID` INTO myclass FROM `SchoolContacts` sc WHERE sc.`ContactID` = _ContactID LIMIT 1;
    CALL `SchoolClassAccess`(myclass, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = 105204;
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

    DELETE FROM `SchoolContacts` WHERE `ContactID` = _ContactID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
