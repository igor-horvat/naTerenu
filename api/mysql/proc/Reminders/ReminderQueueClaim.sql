USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ReminderQueueClaim`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueClaim`(
    IN _ClaimToken VARCHAR(36)
)
MyProc:BEGIN
    -- The worker's claim (ported from weAndMe, emptied of its feeders' re-checks): up to 200
    -- pending rows whose time has come become this run's (Status 1 + ClaimToken, ONE UPDATE,
    -- so two workers cannot both believe they have a row), and are returned.
    --
    -- RE-CHECKED AT FIRE TIME, before the claim: a row is withdrawn (Status 4) when
    --   * its recipient is gone (erased or inactive);
    --   * it is a club's and THE CLUB MAY NOT SEND TO PARENTS NOW: closed, paused, or back in
    --     setup (the status guard's rule, ClubSendCheck: one place says what the statuses
    --     mean, this is its set-based twin for the queue).
    -- A task that adds a Kind adds its own re-check here (the event was cancelled, the charge
    -- was paid), in the same shape:
    --   rsvp (task 16)  EventRsvpReminderRecheck: the occurrence was cancelled or moved, RSVP was
    --                   switched off, or everybody it named has answered by now.
    -- FireAt is UTC: compare with UTC_TIMESTAMP(), never NOW().
    -- Codes: 103602 no claim token.
    DECLARE mycode INT DEFAULT 0;
    IF _ClaimToken IS NULL OR _ClaimToken = '' THEN
        SET mycode = 103602;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    CALL `EventRsvpReminderRecheck`();
    UPDATE `ReminderQueue` q
    LEFT JOIN `Users` u ON u.`UserID` = q.`UserID`
    LEFT JOIN `Clubs` c ON c.`ClubID` = q.`ClubID`
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE q.`Status` = 0
          AND q.`FireAt` <= UTC_TIMESTAMP()
          AND (u.`UserID` IS NULL OR u.`DeletedAt` IS NOT NULL OR u.`Activity` <> 1
               OR (q.`ClubID` > 0 AND (c.`ClubID` IS NULL OR c.`Status` <> 'active')));
    UPDATE `ReminderQueue`
        SET `Status`     = 1,
            `ClaimToken` = _ClaimToken,
            `ClaimedAt`  = NOW(),
            `Attempts`   = `Attempts` + 1
        WHERE `Status` = 0
          AND `FireAt` <= UTC_TIMESTAMP()
          AND `Attempts` < 3
        ORDER BY `FireAt`
        LIMIT 200;
    -- AlertRefID: what the alert points at (an 'rsvp' reminder: its event, so the app opens it); Email for the
    -- 'email' channel (an adult without the app: the worker mails the message).
    SELECT 'claimed' AS _set, q.`QueueID`, q.`Kind`, q.`RefID`, q.`ClubID`, q.`UserID`, q.`FireAt`, q.`Channel`,
        q.`Attempts`, q.`Message`, u.`LangID`, u.`Email`, IF(q.`Kind` = 'rsvp', IFNULL(er.`EventID`, 0), q.`RefID`) AS `AlertRefID`,
        er.`OccurDate`
        FROM `ReminderQueue` q
        INNER JOIN `Users` u ON u.`UserID` = q.`UserID`
        LEFT JOIN `EventRsvpReminders` er ON q.`Kind` = 'rsvp' AND er.`ReminderID` = q.`RefID`
        WHERE q.`ClaimToken` = _ClaimToken AND q.`Status` = 1
        ORDER BY q.`FireAt`, q.`QueueID`;
    SELECT mycode AS exit_code;
END $$

DELIMITER ;
