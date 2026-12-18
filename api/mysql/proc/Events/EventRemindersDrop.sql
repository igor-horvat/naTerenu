USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventRemindersDrop`;
DELIMITER $$
CREATE PROCEDURE `EventRemindersDrop`(
    IN _EventID INT UNSIGNED,
    IN _FromDay DATE,    -- the occurrences' days (OccurDate), inclusive
    IN _ToDay   DATE
)
MyProc:BEGIN
    -- THE RSVP REMINDERS STILL OWED FOR THESE OCCURRENCES, WITHDRAWN (task 16): called by every change of a time, a series,
    -- RSVP's settings, a cancellation and a delete. The queued rows still pending are cancelled (the queue's Status 4, as
    -- ReminderQueueCancel does) and their EventRsvpReminders rows deleted, so the next hourly run queues the new times; a
    -- reminder already sent stays, and with it the once-per-step rule for that occurrence. Internal; no result set.
    UPDATE `ReminderQueue` q
        INNER JOIN `EventRsvpReminders` r ON q.`Kind` = 'rsvp' AND q.`RefID` = r.`ReminderID`
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE r.`EventID` = _EventID AND r.`OccurDate` BETWEEN _FromDay AND _ToDay AND q.`Status` IN (0, 1);
    DELETE r FROM `EventRsvpReminders` r
        WHERE r.`EventID` = _EventID AND r.`OccurDate` BETWEEN _FromDay AND _ToDay
          AND NOT EXISTS (SELECT 1 FROM `ReminderQueue` q WHERE q.`Kind` = 'rsvp' AND q.`RefID` = r.`ReminderID` AND q.`Status` IN (2, 3));
END $$

DELIMITER ;
