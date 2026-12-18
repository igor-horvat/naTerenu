USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedBirthdays`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedBirthdays`()
MyProc:BEGIN
    -- Queues every birthday reminder that comes due in the next 48 hours.
    --
    -- Replaces Phase B's BirthdayRemindersDue, which selected rows for the caller
    -- to fan out. Runs daily; the 48-hour window plus the queue's unique key means
    -- a missed run is caught up by the next one instead of losing a day.
    --
    -- TWO REMINDERS PER BIRTHDAY (DB 38): Kind 'birthday' ReminderDaysBefore days
    -- ahead ("coming up"), and Kind 'birthday_today' on the day itself ("today is").
    -- With ReminderDaysBefore = 0 the two would land on the same morning, so only
    -- the day-of one is queued. Two Kinds rather than one keeps them apart in the
    -- unique key (Kind, RefID, UserID, FireAt, Channel) even on the same FireAt,
    -- and lets the worker word them differently. Re-running stays a no-op: each of
    -- the two is its own key, hit again by INSERT IGNORE.
    --
    -- Only a FOLLOWED birthday reminds (Birthdays.Remind = 1): with it off, neither
    -- is queued, and ReminderQueueClaim withdraws one queued before it was switched off.
    --
    -- WHO GETS TOLD: every member of the household with push on. The fan-out is
    -- one row per recipient at QUEUE time, so a member who leaves tomorrow simply
    -- has their pending rows cancelled with them.
    --
    -- 09:00 in the recipient's own zone, converted to UTC here. CONVERT_TZ returns
    -- NULL when the zone name is unknown -- which it will be on any MySQL without
    -- the timezone tables loaded -- so an unresolvable zone falls back to the
    -- server's own time rather than queueing a NULL FireAt that would never fire.
    DECLARE mycode INT DEFAULT 0;

    INSERT IGNORE INTO `ReminderQueue`
        (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT `Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, 'push' FROM (
        SELECT
            b.`Kind`,
            b.`BirthdayID` AS `RefID`,
            b.`HouseholdID`,
            hm.`UserID`,
            IFNULL(
                CONVERT_TZ(
                    TIMESTAMP(b.`Day`, '09:00:00'),
                    IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`),
                    'UTC'),
                -- FALLBACK when CONVERT_TZ returns NULL, which it does whenever MySQL's
                -- timezone tables are not loaded (`mysql_tzinfo_to_sql`) or the stored zone
                -- name is unknown. This used to fall back to the LOCAL timestamp unchanged,
                -- which silently treats local time as UTC -- two hours wrong in CEST, and
                -- wrong by a whole working day for a distant user, with no error anywhere.
                -- Shifting by the SERVER's real offset is right for anyone in the server's
                -- zone and never worse than the old behaviour. bin/CheckDbTimezones.sh
                -- fails the build when the tables are missing, so this stays a safety net
                -- rather than the normal path.
                DATE_SUB(TIMESTAMP(b.`Day`, '09:00:00'),
                         INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND)
            ) AS `FireAt`
        FROM (
            SELECT
                w.`Kind`, nx.`BirthdayID`, nx.`HouseholdID`,
                DATE_SUB(nx.`NextOccurrence`,
                         INTERVAL IF(w.`Kind` = 'birthday', nx.`ReminderDaysBefore`, 0) DAY) AS `Day`
            FROM (
                SELECT
                    b2.`BirthdayID`, b2.`HouseholdID`, b2.`ReminderDaysBefore`,
                    DATE_ADD(p2.`BirthDate`, INTERVAL
                        (YEAR(CURDATE()) - YEAR(p2.`BirthDate`)
                         + IF(DATE_FORMAT(p2.`BirthDate`, '%m%d') < DATE_FORMAT(CURDATE(), '%m%d'), 1, 0))
                        YEAR) AS `NextOccurrence`
                FROM `Birthdays` b2
                -- DB 36: the date is the person's. Only a FOLLOWED birthday reminds (Remind):
                -- a classmate's is known, not followed.
                INNER JOIN `People` p2 ON p2.`PersonID` = b2.`PersonID` AND p2.`IsDeleted` = 0
                WHERE b2.`IsDeleted` = 0 AND b2.`Remind` = 1 AND p2.`BirthDate` IS NOT NULL
            ) AS nx
            CROSS JOIN (SELECT 'birthday' AS `Kind` UNION ALL SELECT 'birthday_today') w
            -- "0 days before" IS the day: one reminder, the day-of one.
            WHERE w.`Kind` = 'birthday_today' OR nx.`ReminderDaysBefore` > 0
        ) AS b
        INNER JOIN `Households` h
            ON h.`HouseholdID` = b.`HouseholdID` AND h.`IsDeleted` = 0
        INNER JOIN `HouseholdMembers` hm
            ON hm.`HouseholdID` = b.`HouseholdID`
        INNER JOIN `Users` u
            ON u.`UserID` = hm.`UserID`
        INNER JOIN `UserSettings` s
            ON s.`UserID` = hm.`UserID` AND s.`PushNotifications` = 1
        WHERE b.`Day` BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 2 DAY)
    ) AS owed
    -- Before DB 38 a "0 days before" birthday was queued as Kind 'birthday' for the
    -- day itself. One already in the queue from then is that same morning's reminder:
    -- not a second one beside it.
    WHERE NOT (owed.`Kind` = 'birthday_today' AND EXISTS (
        SELECT 1 FROM `ReminderQueue` q
        WHERE q.`Kind` = 'birthday' AND q.`RefID` = owed.`RefID`
          AND q.`UserID` = owed.`UserID` AND q.`FireAt` = owed.`FireAt`));

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
