USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedInventory`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedInventory`(
    -- NULL / 0 = every item (the nightly feed); an ItemID = that one, called by the procs
    -- that change its warranty or services.
    IN _ItemID INT UNSIGNED
)
MyProc:BEGIN
    -- Inventory reminders (devel-PLAN 9A.3 decision 2), 09:00 in each recipient's zone,
    -- for whatever falls in the next 48 hours:
    --   'warranty' (RefID = ItemID): 30 days before the warranty ends, and on the day;
    --   'service'  (RefID = ServiceID): RemindDaysBefore ahead of the next due date, and
    --              on the day -- the next due date computed, never stored.
    -- Only live, not disposed items (a disposed item never reminds). The adults of the
    -- household with push on; children are not nagged about the boiler. Owed rows that
    -- were cancelled are re-armed, as in ReminderQueueFeedEvents.
    --
    -- The warranty end is a CASE, not GREATEST(IFNULL(date, '1000-01-01'), ...): mixing a
    -- DATE with a string literal makes GREATEST a string, and this UNION then truncated
    -- it to '2026'.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myitem INT UNSIGNED DEFAULT 0;
    SET myitem = IFNULL(_ItemID, 0);

    INSERT INTO `ReminderQueue` (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT `Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, 'push' FROM (
        SELECT due.`Kind`, due.`RefID`, due.`HouseholdID`, hm.`UserID`,
               IFNULL(CONVERT_TZ(TIMESTAMP(due.`Day`, '09:00:00'),
                                 IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`), 'UTC'),
                      DATE_SUB(TIMESTAMP(due.`Day`, '09:00:00'),
                               INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND)) AS `FireAt`
        FROM (
            SELECT 'warranty' AS `Kind`, i.`ItemID` AS `RefID`, i.`HouseholdID`,
                   DATE_SUB((CASE WHEN i.`ExtWarrantyUntil` IS NULL THEN i.`WarrantyUntil` WHEN i.`WarrantyUntil` IS NULL THEN i.`ExtWarrantyUntil` ELSE GREATEST(i.`WarrantyUntil`, i.`ExtWarrantyUntil`) END), INTERVAL w.`Lead` DAY) AS `Day`
            FROM `InventoryItems` i
            CROSS JOIN (SELECT 30 AS `Lead` UNION ALL SELECT 0) w
            WHERE i.`IsDeleted` = 0 AND i.`DisposedAt` IS NULL
              AND (myitem = 0 OR i.`ItemID` = myitem)
              AND (CASE WHEN i.`ExtWarrantyUntil` IS NULL THEN i.`WarrantyUntil` WHEN i.`WarrantyUntil` IS NULL THEN i.`ExtWarrantyUntil` ELSE GREATEST(i.`WarrantyUntil`, i.`ExtWarrantyUntil`) END) IS NOT NULL
            UNION ALL
            SELECT 'service', s.`ServiceID`, s.`HouseholdID`,
                   DATE_SUB(s.`NextDue`, INTERVAL IF(w.`IsDueDay` = 1, 0, s.`RemindDaysBefore`) DAY)
            FROM `InventoryServices` s
            INNER JOIN `InventoryItems` i ON i.`ItemID` = s.`ItemID` AND i.`IsDeleted` = 0 AND i.`DisposedAt` IS NULL
            CROSS JOIN (SELECT 0 AS `IsDueDay` UNION ALL SELECT 1) w
            WHERE s.`IsActive` = 1 AND (myitem = 0 OR s.`ItemID` = myitem)
        ) AS due
        INNER JOIN `Households` h ON h.`HouseholdID` = due.`HouseholdID` AND h.`IsDeleted` = 0
        INNER JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = due.`HouseholdID` AND hm.`Role` <> 2
        INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
        INNER JOIN `UserSettings` st ON st.`UserID` = hm.`UserID` AND st.`PushNotifications` = 1
        WHERE due.`Day` BETWEEN DATE_SUB(CURDATE(), INTERVAL 1 DAY) AND DATE_ADD(CURDATE(), INTERVAL 2 DAY)
    ) AS owed
    WHERE owed.`FireAt` BETWEEN UTC_TIMESTAMP() AND DATE_ADD(UTC_TIMESTAMP(), INTERVAL 48 HOUR)
    ON DUPLICATE KEY UPDATE
        `ClaimToken` = IF(`Status` = 4, NULL, `ClaimToken`),
        `Status`     = IF(`Status` = 4, 0, `Status`);

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
