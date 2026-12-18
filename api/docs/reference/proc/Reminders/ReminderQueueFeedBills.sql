USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedBills`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedBills`()
MyProc:BEGIN
    -- Queues a reminder for every bill whose ReminderDaysBefore window opens in
    -- the next 48 hours, and a second one on the due date itself for anything
    -- still unpaid.
    --
    -- WHO GETS TOLD: the assignee if there is one, otherwise every adult in the
    -- household. Children (role 2) are never told about a bill -- they cannot see
    -- the module, and a push is not a loophole around that.
    --
    -- 09:00 in the recipient's own zone. CONVERT_TZ returns NULL for a zone name
    -- MySQL does not know -- which is every zone, on a server without the timezone
    -- tables loaded -- so an unresolvable zone falls back to server time rather
    -- than queueing a NULL FireAt that would never fire.
    DECLARE mycode INT DEFAULT 0;

    INSERT IGNORE INTO `ReminderQueue`
        (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT
        'bill',
        b.`BillID`,
        b.`HouseholdID`,
        hm.`UserID`,
        IFNULL(
            CONVERT_TZ(
                TIMESTAMP(DATE_SUB(b.`DueDate`, INTERVAL IF(w.`IsDueDay` = 1, 0, b.`ReminderDaysBefore`) DAY), '09:00:00'),
                IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`), 'UTC'),
            -- FALLBACK when CONVERT_TZ returns NULL, which it does whenever MySQL's
            -- timezone tables are not loaded (`mysql_tzinfo_to_sql`) or the stored zone
            -- name is unknown. This used to fall back to the LOCAL timestamp unchanged,
            -- which silently treats local time as UTC -- two hours wrong in CEST, and
            -- wrong by a whole working day for a distant user, with no error anywhere.
            -- Shifting by the SERVER's real offset is right for anyone in the server's
            -- zone and never worse than the old behaviour. bin/CheckDbTimezones.sh
            -- fails the build when the tables are missing, so this stays a safety net
            -- rather than the normal path.
            DATE_SUB(TIMESTAMP(DATE_SUB(b.`DueDate`, INTERVAL IF(w.`IsDueDay` = 1, 0, b.`ReminderDaysBefore`) DAY), '09:00:00'),
                     INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND)
        ),
        'push'
    FROM `Bills` b
    -- Two reminders per occurrence: ReminderDaysBefore ahead, and the due date itself.
    -- With ReminderDaysBefore = 0 both land on the same FireAt and the unique key keeps
    -- one. Paying cancels whatever is still queued (BillMarkPaid), so a bill settled
    -- after the first reminder never sends the second.
    CROSS JOIN (SELECT 0 AS `IsDueDay` UNION ALL SELECT 1) w
    INNER JOIN `Households` h
        ON h.`HouseholdID` = b.`HouseholdID` AND h.`IsDeleted` = 0
    INNER JOIN `HouseholdMembers` hm
        ON hm.`HouseholdID` = b.`HouseholdID`
       AND hm.`Role` <> 2
       AND (b.`AssignedToUserID` IS NULL OR b.`AssignedToUserID` = hm.`UserID`
            -- An assignee who is no longer an adult of this family counts as nobody
            -- in particular. Leaving or being removed does not clear the column, and
            -- without this a bill assigned to someone who left reminded NO ONE.
            OR NOT EXISTS (SELECT 1 FROM `HouseholdMembers` a
                            WHERE a.`HouseholdID` = b.`HouseholdID`
                              AND a.`UserID` = b.`AssignedToUserID` AND a.`Role` <> 2))
    INNER JOIN `Users` u ON u.`UserID` = hm.`UserID`
    INNER JOIN `UserSettings` s
        ON s.`UserID` = hm.`UserID` AND s.`PushNotifications` = 1
    WHERE b.`IsArchived` = 0
      AND DATE_SUB(b.`DueDate`, INTERVAL IF(w.`IsDueDay` = 1, 0, b.`ReminderDaysBefore`) DAY)
          BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 2 DAY)
      -- Nothing is chased for an occurrence already settled.
      AND NOT EXISTS (
            SELECT 1 FROM `BillPayments` p
            WHERE p.`BillID` = b.`BillID` AND p.`PeriodDate` = b.`DueDate`);

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
