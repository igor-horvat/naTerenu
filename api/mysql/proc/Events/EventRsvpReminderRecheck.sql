USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventRsvpReminderRecheck`;
DELIMITER $$
CREATE PROCEDURE `EventRsvpReminderRecheck`()
MyProc:BEGIN
    -- THE RSVP REMINDER'S RE-CHECK AT FIRE TIME (task 16; the queue's rule: "a task that adds a kind adds its re-check to
    -- ReminderQueueClaim" -- called from there, before the claim). A due 'rsvp' row is withdrawn (Status 4) when its
    -- EventRsvpReminders row is gone (a change dropped it), the event was deleted or cancelled, RSVP was switched off, that
    -- occurrence was cancelled, or EVERY member it named has an answer by now. Internal; no result set.
    UPDATE `ReminderQueue` q
        LEFT JOIN `EventRsvpReminders` r ON r.`ReminderID` = q.`RefID`
        LEFT JOIN `Events` e ON e.`EventID` = r.`EventID`
        LEFT JOIN `EventExceptions` x ON x.`EventID` = r.`EventID` AND x.`OccurDate` = r.`OccurDate`
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE q.`Kind` = 'rsvp' AND q.`Status` = 0 AND q.`FireAt` <= UTC_TIMESTAMP()
          AND (r.`ReminderID` IS NULL OR e.`EventID` IS NULL OR e.`DeletedAt` IS NOT NULL OR e.`CancelledAt` IS NOT NULL OR e.`RsvpOn` = 0
               OR IFNULL(x.`Cancelled`, 0) = 1
               OR (SELECT COUNT(*) FROM `EventReplies` rp
                       WHERE rp.`EventID` = r.`EventID` AND rp.`OccurDate` = r.`OccurDate` AND FIND_IN_SET(rp.`MemberID`, r.`MemberIDs`) > 0)
                  >= 1 + CHAR_LENGTH(r.`MemberIDs`) - CHAR_LENGTH(REPLACE(r.`MemberIDs`, ',', '')));
END $$

DELIMITER ;
