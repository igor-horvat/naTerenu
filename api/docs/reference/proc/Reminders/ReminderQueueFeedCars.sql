USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedCars`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedCars`(
    -- NULL / 0 = every car (the nightly feed); a CarID = that one, called by the procs
    -- that save its fuelings, costs and schedule -- so a fueling that takes the odometer
    -- past a service's km reminds within minutes (the next drain), not tonight.
    IN _CarID INT UNSIGNED
)
MyProc:BEGIN
    -- DB 55: car services coming due, from the same figures the screen and Home show
    -- (CarServiceDueFill). Copied from how ReminderQueueFeedInventory feeds 'service',
    -- with one difference: a car's due moves with its odometer, not only with the
    -- calendar, so there is no fixed day to queue ahead for. Instead each item says
    -- what has already been sent about its current due (CarServices.RemindStage):
    --   1 soon  -- RemindDays before the date, the odometer within RemindKm of the km,
    --              or the day the km is likely reached within RemindDays;
    --   2 due   -- the date reached, or the odometer past the km.
    -- When the status is past the stage, one row per recipient is queued and the stage
    -- raised -- so whichever trigger comes first, each due sends at most one "soon" and
    -- one "due". Done or a changed schedule puts the stage back to 0.
    --
    -- FireAt: 09:00 today in the recipient's zone, or now when that has passed (a
    -- fueling saved in the evening). Recipients: the car's main drivers who are still
    -- in the family; none = the family's adults. With push on, as for Inventory.
    -- Suspended cars and paused items never remind.
    DECLARE mycode INT DEFAULT 0;

    CALL `CarServiceDueFill`(0, IFNULL(_CarID, 0));

    -- A derived table, as in ReminderQueueFeedInventory: the ON DUPLICATE KEY below then
    -- names ReminderQueue's own Status, not tmpCarServiceDue's.
    INSERT INTO `ReminderQueue` (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT `Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, 'push' FROM (
    SELECT 'car_service' AS `Kind`, d.`ServiceID` AS `RefID`, d.`HouseholdID`, hm.`UserID`,
           GREATEST(UTC_TIMESTAMP(),
                    IFNULL(CONVERT_TZ(TIMESTAMP(CURDATE(), '09:00:00'),
                                      IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`), 'UTC'),
                           DATE_SUB(TIMESTAMP(CURDATE(), '09:00:00'),
                                    INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND))) AS `FireAt`
    FROM `tmpCarServiceDue` d
    INNER JOIN `Households` h ON h.`HouseholdID` = d.`HouseholdID` AND h.`IsDeleted` = 0
    INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = d.`HouseholdID`
    INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
    INNER JOIN `UserSettings` st ON st.`UserID` = hm.`UserID` AND st.`PushNotifications` = 1
    WHERE d.`IsActive` = 1 AND d.`Suspended` = 0 AND d.`Status` > d.`RemindStage`
      AND (EXISTS (SELECT 1 FROM `CarDrivers` cd
                    WHERE cd.`CarID` = d.`CarID` AND cd.`UserID` = hm.`UserID`)
           OR (hm.`Role` IN (0, 1)
               AND NOT EXISTS (SELECT 1 FROM `CarDrivers` cd2
                               INNER JOIN `HouseholdMembers` hm2
                                   ON hm2.`HouseholdID` = d.`HouseholdID` AND hm2.`UserID` = cd2.`UserID`
                               WHERE cd2.`CarID` = d.`CarID`)))
    ) AS owed
    ON DUPLICATE KEY UPDATE
        `ClaimToken` = IF(`Status` = 4, NULL, `ClaimToken`),
        `Status`     = IF(`Status` = 4, 0, `Status`);

    UPDATE `CarServices` s
    INNER JOIN `tmpCarServiceDue` d ON d.`ServiceID` = s.`ServiceID`
    SET s.`RemindStage` = d.`Status`
    WHERE d.`IsActive` = 1 AND d.`Suspended` = 0 AND d.`Status` > d.`RemindStage`;

    DROP TEMPORARY TABLE IF EXISTS `tmpCarServiceDue`;
    DROP TEMPORARY TABLE IF EXISTS `tmpCarKm`;
    SELECT mycode AS exit_code;
END $$
DELIMITER ;
