USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedMedications`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedMedications`(
    -- NULL or 0 = every medication (the nightly feed). A MedicationID = just that
    -- one, called by MedicationSave / MedicationArchive / MedicationDoseUndo, so a
    -- time set at 10:00 for 11:00 is not left waiting for tomorrow's run.
    IN _MedicationID INT UNSIGNED,
    -- The local day to start from; NULL = the server's. Two days are queued, this
    -- one and the next, so a dose early in the morning is queued before it is due
    -- wherever the family is -- the nightly run is at 00:20 server time.
    IN _ForDate      DATE
)
MyProc:BEGIN
    -- One reminder per scheduled time x day x recipient.
    --
    -- WHO GETS TOLD: the person it is FOR (if a member) and whoever ADDED it -- the
    -- caregiver -- both only while they are members of the family, with push on.
    -- Never anybody else, which also keeps a PRIVATE medication private: those two
    -- are exactly the people who can see it.
    --
    -- NOT QUEUED: as-needed medications (no schedule), Remind = 0, archived ones,
    -- days outside the course (StartDate .. EndDate), and a slot whose dose is
    -- already recorded -- taken early, nobody needs telling.
    --
    -- TIME. MedicationTimes are local wall clock, read in each RECIPIENT's
    -- Users.Timezone and converted to UTC -- the same CONVERT_TZ and fallback as
    -- ReminderQueueFeedHabits. Only FireAt in the next 48 hours, and never one
    -- already past, so a save at 10:00 does not fire the 08:00 dose at once.
    --
    -- RE-ARMING, the ReminderQueueFeedEvents rule: a cancelled row keeps its unique
    -- key, so one that is owed again is set back to pending. Only what this run
    -- computes as owed is touched -- a dose recorded since, an archive or a member
    -- who left keeps theirs cancelled.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mymed  INT UNSIGNED DEFAULT 0;
    DECLARE myday  DATE;

    SET mymed = IFNULL(_MedicationID, 0);
    SET myday = IFNULL(_ForDate, CURDATE());

    INSERT INTO `ReminderQueue`
        (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT `Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel` FROM (
        SELECT
            'medication' AS `Kind`,
            m.`MedicationID` AS `RefID`,
            m.`HouseholdID`,
            hm.`UserID`,
            IFNULL(
                CONVERT_TZ(TIMESTAMP(dd.`Day`, mt.`DoseTime`),
                           IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`),
                           'UTC'),
                DATE_SUB(TIMESTAMP(dd.`Day`, mt.`DoseTime`),
                         INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND)
            ) AS `FireAt`,
            'push' AS `Channel`
        FROM `Medications` m
        INNER JOIN `Households` h ON h.`HouseholdID` = m.`HouseholdID` AND h.`IsDeleted` = 0
        INNER JOIN `MedicationTimes` mt ON mt.`MedicationID` = m.`MedicationID`
        INNER JOIN (SELECT myday AS `Day` UNION ALL SELECT DATE_ADD(myday, INTERVAL 1 DAY)) dd
        INNER JOIN `HouseholdMembers` hm
            ON hm.`HouseholdID` = m.`HouseholdID`
           AND (hm.`UserID` = m.`CreatedByUserID` OR hm.`UserID` = m.`ForUserID`)
        INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
        INNER JOIN `UserSettings` s ON s.`UserID` = hm.`UserID` AND s.`PushNotifications` = 1
        WHERE (mymed = 0 OR m.`MedicationID` = mymed)
          AND m.`IsArchived` = 0
          AND m.`Remind` = 1
          AND m.`Schedule` <> 'as_needed'
          AND dd.`Day` >= m.`StartDate`
          AND (m.`EndDate` IS NULL OR dd.`Day` <= m.`EndDate`)
          AND (m.`Schedule` = 'daily' OR (m.`Weekdays` & (1 << WEEKDAY(dd.`Day`))) > 0)
          AND NOT EXISTS (SELECT 1 FROM `MedicationDoses` d
                           WHERE d.`MedicationID` = m.`MedicationID`
                             AND d.`DoseDate` = dd.`Day`
                             AND d.`DoseTime` = mt.`DoseTime`)
    ) AS owed
    WHERE owed.`FireAt` BETWEEN UTC_TIMESTAMP() AND DATE_ADD(UTC_TIMESTAMP(), INTERVAL 48 HOUR)
    -- Owed again after a cancel: back to pending. ClaimToken is assigned first, while
    -- `Status` still holds the old value (MySQL applies these left to right).
    ON DUPLICATE KEY UPDATE
        `ClaimToken` = IF(`Status` = 4, NULL, `ClaimToken`),
        `Status`     = IF(`Status` = 4, 0, `Status`);

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
