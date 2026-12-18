USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdCreate`;
DELIMITER $$
CREATE PROCEDURE `HouseholdCreate`(
    IN _UserID INT UNSIGNED,
    IN _Name   VARCHAR(60)
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE newid INT UNSIGNED DEFAULT 0;
    DECLARE mycolour CHAR(7) DEFAULT '#4F86F7';
    DECLARE mysuffix CHAR(8) DEFAULT '';
    DECLARE taken INT DEFAULT 1;

    DECLARE rollbackflag INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollbackflag = 1;

    -- Short join code, retried until unique. UUID()'s leading bytes are time-based,
    -- so a collision needs two households created inside the same 100ns tick — the
    -- loop is cheap insurance, not an expected path.
    WHILE taken > 0 DO
        SET mysuffix = UPPER(SUBSTRING(REPLACE(UUID(), '-', ''), 1, 8));
        SELECT COUNT(*) INTO taken FROM `Households` WHERE `InviteCode` = mysuffix;
    END WHILE;

    START TRANSACTION;

    INSERT INTO `Households` (`OwnerUserID`, `Name`, `InviteCode`)
        VALUES (_UserID, IFNULL(NULLIF(TRIM(_Name), ''), 'My family'), mysuffix);
    SET newid = LAST_INSERT_ID();

    -- The creator is member zero, role 0 (owner).
    INSERT INTO `HouseholdMembers` (`HouseholdID`, `UserID`, `Role`, `Colour`)
        VALUES (newid, _UserID, 0, mycolour);
    -- DB 36: the owner is the first person in the family's list.
    CALL `PersonEnsureMember`(newid, _UserID);

    -- Make it the active one. UserSettings may not exist yet for a very fresh
    -- account, hence the INSERT IGNORE first — same belt-and-braces as UserSignUp.
    INSERT IGNORE INTO `UserSettings` (`UserID`) VALUES (_UserID);
    UPDATE `UserSettings` SET `ActiveHouseholdID` = newid WHERE `UserID` = _UserID;

    -- Two starter lists (BUILD-STEPS 7.3). A household organiser that opens on an
    -- empty screen asks the user to invent the structure; these are the two lists
    -- every family turns out to want, and an unwanted one is archived in a tap.
    --
    -- Inserted DIRECTLY rather than through ListCreate, on purpose:
    --   * ListCreate calls ModuleQuotaCheck, and seeding must not be refused for
    --     want of a plan -- this is the free tier's starting state, not a purchase;
    --   * it is inside this proc's transaction, so a household either exists with
    --     its lists or does not exist at all.
    --
    -- Modules.lists.FreeQuota is 2 BECAUSE of these two rows. Seeding two against a
    -- quota of one would put every new free household over its allowance at the
    -- moment of creation, making both lists read-only before anybody touched them.
    -- Change either number and change the other.
    INSERT INTO `Lists` (`HouseholdID`, `Title`, `Kind`, `Colour`, `SortOrder`, `CreatedByUserID`)
        VALUES (newid, 'Shopping', 'shopping', '#4F86F7', 10, _UserID),
               (newid, 'To do',    'todo',     '#30A46C', 20, _UserID);

    -- The default calendar (E2): every event belongs to one, and "Family" is where
    -- an event goes when none is chosen. Seeded here for the same two reasons as the
    -- lists -- not refused for want of a plan, and inside this transaction.
    INSERT INTO `Calendars` (`HouseholdID`, `OwnerUserID`, `Name`, `Colour`, `Visibility`, `IsDefault`, `SortOrder`)
        VALUES (newid, NULL, 'Family', '#4F86F7', 'household', 1, 0);

    IF rollbackflag THEN
        SET mycode = 103010;
        ROLLBACK;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT
        h.`HouseholdID`, h.`OwnerUserID`, h.`Name`, h.`InviteCode`, h.`DateLC`,
        0 AS `MyRole`, 1 AS `MemberCount`
    FROM `Households` h
    WHERE h.`HouseholdID` = newid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
