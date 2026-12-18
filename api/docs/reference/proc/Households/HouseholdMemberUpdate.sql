USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdMemberUpdate`;
DELIMITER $$
CREATE PROCEDURE `HouseholdMemberUpdate`(
    IN _HouseholdID  INT UNSIGNED,
    IN _ActorUserID  INT UNSIGNED,
    IN _TargetUserID INT UNSIGNED,
    IN _Role         TINYINT UNSIGNED,
    IN _Colour       CHAR(7),
    IN _DisplayName  VARCHAR(60)
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE actorrole  INT DEFAULT -1;
    DECLARE targetrole INT DEFAULT -1;

    SELECT `Role` INTO actorrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _ActorUserID LIMIT 1;
    SELECT `Role` INTO targetrole FROM `HouseholdMembers`
        WHERE `HouseholdID` = _HouseholdID AND `UserID` = _TargetUserID LIMIT 1;

    IF actorrole < 0 OR targetrole < 0 THEN
        SET mycode = 103001; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- Colour and display name are yours to change; role is the owner's to change.
    IF _ActorUserID <> _TargetUserID AND actorrole <> 0 THEN
        SET mycode = 103002; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Role IS NOT NULL AND actorrole <> 0 THEN
        SET mycode = 103002; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    -- The owner may not demote themselves: a household with no owner has nobody who
    -- can invite, rename or remove, and nothing else in the schema would repair it.
    IF _Role IS NOT NULL AND _TargetUserID = _ActorUserID AND actorrole = 0 AND _Role <> 0 THEN
        SET mycode = 103007; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    UPDATE `HouseholdMembers`
    SET
        `Role`        = IFNULL(_Role, `Role`),
        `Colour`      = IFNULL(NULLIF(TRIM(_Colour), ''), `Colour`),
        `DisplayName` = IF(_DisplayName IS NULL, `DisplayName`, NULLIF(TRIM(_DisplayName), ''))
    WHERE `HouseholdID` = _HouseholdID AND `UserID` = _TargetUserID;
    -- DB 36: People.Name of a member is the family's name for them.
    IF _DisplayName IS NOT NULL THEN
        CALL `PersonMemberNameSync`(_TargetUserID);
    END IF;

    -- Handing the role 0 to someone else also moves Households.OwnerUserID, so the
    -- two never disagree — MaxMembers is read off the owner's plan.
    IF _Role IS NOT NULL AND _Role = 0 THEN
        UPDATE `Households` SET `OwnerUserID` = _TargetUserID WHERE `HouseholdID` = _HouseholdID;
        UPDATE `HouseholdMembers` SET `Role` = 1
            WHERE `HouseholdID` = _HouseholdID AND `UserID` = _ActorUserID AND _ActorUserID <> _TargetUserID;
    END IF;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
