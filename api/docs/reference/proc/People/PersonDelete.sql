USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonDelete`;
DELIMITER $$
CREATE PROCEDURE `PersonDelete`(
    IN _PersonID INT UNSIGNED,
    IN _UserID   INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. Take somebody off the family's list. Soft, like a birthday: an exchange
    -- that was revealed still shows who took part. Their birthday goes, and so do their
    -- places as a school contact and their relations. DB 39: as a classmate or a
    -- classmate's parent they stay in the class as just a name (and notes / phone).
    --
    -- Refused while something still depends on them -- remove that first:
    --   a member of the family (My family removes members), an exchange that is not
    --   revealed yet (the draw would not add up), a class or a running medication FOR
    --   them. Never gated on a module: removing is always allowed.
    --
    -- Exit codes: 0 ok | 103001 not a member | 105501 no such person
    --   | 105502 not yours to change | 105505 still a member of the family
    --   | 105506 in a Secret Santa that is not revealed | 105507 a class is for them
    --   | 105508 a medication is for them.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;

    CALL `PersonAccess`(_PersonID, _UserID, myhouse, myrole, mycanedit);
    IF myhouse = 0 THEN
        SET mycode = 105501;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mycanedit = 0 THEN
        SET mycode = 105502;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF EXISTS (SELECT 1 FROM `People` p
                INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = p.`HouseholdID` AND hm.`UserID` = p.`UserID`
                WHERE p.`PersonID` = _PersonID) THEN
        SET mycode = 105505;
    ELSEIF EXISTS (SELECT 1 FROM `SantaParticipants` sp
                    INNER JOIN `SantaExchanges` e ON e.`ExchangeID` = sp.`ExchangeID`
                    WHERE sp.`PersonID` = _PersonID AND e.`Status` <> 'revealed') THEN
        SET mycode = 105506;
    ELSEIF EXISTS (SELECT 1 FROM `SchoolClasses` WHERE `ForPersonID` = _PersonID) THEN
        SET mycode = 105507;
    ELSEIF EXISTS (SELECT 1 FROM `Medications` WHERE `ForPersonID` = _PersonID AND `IsArchived` = 0) THEN
        SET mycode = 105508;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `People` SET `IsDeleted` = 1 WHERE `PersonID` = _PersonID;
    CALL `PersonBirthdaySync`(_PersonID, _UserID, NULL, NULL);
    UPDATE `SchoolClassmates` sm INNER JOIN `People` p ON p.`PersonID` = sm.`PersonID`
        SET sm.`Name` = p.`Name`, sm.`Notes` = p.`Notes`, sm.`PersonID` = NULL
        WHERE sm.`PersonID` = _PersonID;
    UPDATE `SchoolClassmateParents` cp INNER JOIN `People` p ON p.`PersonID` = cp.`PersonID`
        SET cp.`Name` = p.`Name`, cp.`Phone` = p.`Phone`, cp.`PersonID` = NULL
        WHERE cp.`PersonID` = _PersonID;
    DELETE FROM `SchoolContacts`   WHERE `PersonID` = _PersonID;
    DELETE FROM `PersonRelations`  WHERE `PersonID` = _PersonID OR `RelatedPersonID` = _PersonID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
