USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonBirthdaySync`;
DELIMITER $$
CREATE PROCEDURE `PersonBirthdaySync`(
    IN _PersonID           INT UNSIGNED,
    IN _UserID             INT UNSIGNED,      -- who made the change; CreatedBy of a new row
    IN _Remind             TINYINT UNSIGNED,  -- NULL keeps (a new row: 0 for 'school', else 1)
    IN _ReminderDaysBefore TINYINT UNSIGNED   -- NULL keeps (a new row: 1)
)
MyProc:BEGIN
    -- DB 36. A birthday IS a person with a BirthDate: one live Birthdays row per dated,
    -- live person, and none for anybody else. Every proc that changes People.BirthDate
    -- or deletes a person calls this. A date cleared and set again revives the same row
    -- (UK PersonID), so its gift ideas come back with it.
    --
    -- A helper: no exit code, no result set.
    DECLARE myhouse  INT UNSIGNED DEFAULT 0;
    DECLARE mydate   DATE DEFAULT NULL;
    DECLARE mydel    TINYINT DEFAULT 1;
    DECLARE mycircle VARCHAR(10) DEFAULT '';

    SELECT p.`HouseholdID`, p.`BirthDate`, p.`IsDeleted`, p.`Circle`
        INTO myhouse, mydate, mydel, mycircle
        FROM `People` p WHERE p.`PersonID` = _PersonID LIMIT 1;
    IF myhouse = 0 THEN
        LEAVE MyProc;
    END IF;

    IF mydate IS NOT NULL AND mydel = 0 THEN
        INSERT INTO `Birthdays` (`HouseholdID`, `PersonID`, `Remind`, `ReminderDaysBefore`, `CreatedByUserID`)
            VALUES (myhouse, _PersonID, IFNULL(_Remind, IF(mycircle = 'school', 0, 1)),
                    IFNULL(_ReminderDaysBefore, 1), _UserID)
            ON DUPLICATE KEY UPDATE
                `IsDeleted`          = 0,
                `Remind`             = IFNULL(_Remind, `Remind`),
                `ReminderDaysBefore` = IFNULL(_ReminderDaysBefore, `ReminderDaysBefore`);
    ELSE
        UPDATE `Birthdays` SET `IsDeleted` = 1 WHERE `PersonID` = _PersonID AND `IsDeleted` = 0;
    END IF;
END $$
DELIMITER ;
