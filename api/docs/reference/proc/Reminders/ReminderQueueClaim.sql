USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueClaim`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueClaim`(
    IN _ClaimToken VARCHAR(36)
)
MyProc:BEGIN
    -- Take ownership of everything due, then hand back what was taken.
    --
    -- The UPDATE goes FIRST and the SELECT reads back by token. Doing it the other
    -- way round -- select the due rows, then mark them -- is the classic queue
    -- race: two workers read the same rows and both send. The UPDATE is atomic on
    -- its own, so whichever worker gets there first owns them and the second one
    -- claims nothing.
    --
    -- This still expects ONE worker instance (WORKER_ENABLED). The token is what
    -- keeps a second instance from double-sending on the day somebody starts one
    -- by accident, not permission to run two.
    --
    -- Attempts is bumped here rather than on failure, so a row that kills the
    -- worker mid-send cannot be retried for ever: it has already been counted.
    --
    -- The batch size is the literal 200 and not a parameter: MySQL will not take a
    -- variable in LIMIT outside a prepared statement, and a parameter that the
    -- procedure then ignores is worse than no parameter at all. 200 pushes is a
    -- few seconds of work; a backlog drains over consecutive ticks.
    DECLARE mycode INT DEFAULT 0;

    IF _ClaimToken IS NULL OR _ClaimToken = '' THEN
        SET mycode = 103602;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- A birthday reminder queued while the birthday was followed, and no longer is by
    -- the time it is due: Remind switched off, the birthday or its date gone. The
    -- feeder queues up to two days ahead, and none of the procs that change a
    -- birthday cancels its queue rows, so the switch is honoured here, at fire time.
    UPDATE `ReminderQueue` q
    LEFT JOIN `Birthdays` b ON b.`BirthdayID` = q.`RefID`
    LEFT JOIN `People`    p ON p.`PersonID` = b.`PersonID`
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE q.`Status` = 0
          AND q.`FireAt` <= UTC_TIMESTAMP()
          AND q.`Kind` IN ('birthday', 'birthday_today')
          AND (b.`BirthdayID` IS NULL OR b.`IsDeleted` = 1 OR b.`Remind` = 0
               OR p.`PersonID` IS NULL OR p.`IsDeleted` = 1 OR p.`BirthDate` IS NULL);

    -- DB 50: a chat reminder whose reminder is gone (its message deleted for
    -- everyone, the group deleted) or cancelled, or whose recipient is no longer in
    -- the chat or the family -- withdrawn at fire time rather than by every proc that
    -- removes a member.
    UPDATE `ReminderQueue` q
    LEFT JOIN `MessageReminders` mr ON mr.`ReminderID` = q.`RefID`
    LEFT JOIN `Messages` mm ON mm.`MessageID` = mr.`MessageID`
    LEFT JOIN `ConversationMembers` mcm
        ON mcm.`ConversationID` = mm.`ConversationID` AND mcm.`UserID` = q.`UserID`
    LEFT JOIN `HouseholdMembers` mhm
        ON mhm.`HouseholdID` = mm.`HouseholdID` AND mhm.`UserID` = q.`UserID`
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE q.`Status` = 0
          AND q.`FireAt` <= UTC_TIMESTAMP()
          AND q.`Kind` = 'message'
          AND (mr.`ReminderID` IS NULL OR mr.`Status` = 2 OR mm.`MessageID` IS NULL
               OR mm.`IsDeleted` = 1 OR mcm.`UserID` IS NULL OR mhm.`UserID` IS NULL);

    -- DB 51: a note's "Remind me" whose reminder was cancelled or moved to another time
    -- (FireAt no longer its RemindAt), whose recipient was taken off it, whose note is in
    -- the trash or gone, or whose recipient can no longer see the note (left the family;
    -- a private notebook is its owner's alone).
    UPDATE `ReminderQueue` q
    LEFT JOIN `NoteReminders` nr ON nr.`NoteID` = q.`RefID`
    LEFT JOIN `NoteReminderRecipients` nrr
        ON nrr.`ReminderID` = nr.`ReminderID` AND nrr.`UserID` = q.`UserID`
    LEFT JOIN `Notes` nn ON nn.`NoteID` = q.`RefID`
    LEFT JOIN `Notebooks` nnb ON nnb.`NotebookID` = nn.`NotebookID`
    LEFT JOIN `HouseholdMembers` nhm
        ON nhm.`HouseholdID` = nn.`HouseholdID` AND nhm.`UserID` = q.`UserID`
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE q.`Status` = 0
          AND q.`FireAt` <= UTC_TIMESTAMP()
          AND q.`Kind` = 'note'
          AND (nr.`ReminderID` IS NULL OR nr.`RemindAt` <> q.`FireAt` OR nrr.`UserID` IS NULL
               OR nn.`NoteID` IS NULL OR nn.`DeletedAt` IS NOT NULL OR nhm.`UserID` IS NULL
               OR nnb.`NotebookID` IS NULL
               OR (nnb.`Visibility` <> 'household' AND IFNULL(nnb.`OwnerUserID`, 0) <> q.`UserID`));

    -- DB 54: "your period may start in N days", withdrawn at fire time when it no longer
    -- holds: the period it was forecast from is gone (deleted, the account erased), a
    -- newer one has been logged since (it came early -- nothing to warn about), the
    -- reminder was switched off, or one from the same forecast already went out (the
    -- forecast moved a day between two nightly runs and queued a second FireAt).
    UPDATE `ReminderQueue` q
    LEFT JOIN `CyclePeriods` cp ON cp.`PeriodID` = q.`RefID` AND cp.`UserID` = q.`UserID`
    LEFT JOIN `ModuleSettings` crd
        ON crd.`UserID` = q.`UserID` AND crd.`ModuleKey` = 'cycle' AND crd.`SettingKey` = 'remindDays'
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE q.`Status` = 0
          AND q.`FireAt` <= UTC_TIMESTAMP()
          AND q.`Kind` = 'cycle'
          AND (cp.`PeriodID` IS NULL
               OR IFNULL(crd.`Value`, '') = 'off'
               OR EXISTS (SELECT 1 FROM `CyclePeriods` cn
                          WHERE cn.`UserID` = q.`UserID` AND cn.`StartDate` > cp.`StartDate`)
               -- Another row of the same forecast went out already, or is due in this
               -- same batch and was queued first: one reminder per forecast.
               -- DISTINCT materialises the derived table: MySQL refuses a plain read
               -- of the table being updated (error 1093) once it merges it.
               OR EXISTS (SELECT 1 FROM (SELECT DISTINCT `QueueID`, `UserID`, `RefID`, `Status`, `FireAt`
                                         FROM `ReminderQueue`
                                         WHERE `Kind` = 'cycle' AND `Status` IN (0, 1, 2)) cs
                          WHERE cs.`UserID` = q.`UserID` AND cs.`RefID` = q.`RefID`
                            AND cs.`QueueID` <> q.`QueueID`
                            AND (cs.`Status` IN (1, 2)
                                 OR (cs.`Status` = 0 AND cs.`FireAt` <= UTC_TIMESTAMP()
                                     AND cs.`QueueID` < q.`QueueID`))));

    -- DB 55: a car service reminder whose item is gone or paused, whose car was deleted
    -- or suspended, whose due is over (done or the schedule changed: RemindStage back to
    -- 0), or whose recipient is no longer in the car's family -- or that a newer one about
    -- the same item has overtaken in this batch ("soon" not sent yet when a fueling
    -- made it "due": only "due" goes out).
    UPDATE `ReminderQueue` q
    LEFT JOIN `CarServices` crs ON crs.`ServiceID` = q.`RefID`
    LEFT JOIN `Cars` crc ON crc.`CarID` = crs.`CarID`
    LEFT JOIN `HouseholdMembers` crm ON crm.`HouseholdID` = crc.`HouseholdID` AND crm.`UserID` = q.`UserID`
        SET q.`Status` = 4, q.`ClaimToken` = NULL
        WHERE q.`Status` = 0
          AND q.`FireAt` <= UTC_TIMESTAMP()
          AND q.`Kind` = 'car_service'
          AND (crs.`ServiceID` IS NULL OR crs.`IsActive` = 0 OR crs.`RemindStage` = 0
               OR crc.`CarID` IS NULL OR crc.`SuspendedAt` IS NOT NULL OR crm.`UserID` IS NULL
               -- DISTINCT materialises the derived table (error 1093 otherwise), as above.
               OR EXISTS (SELECT 1 FROM (SELECT DISTINCT `QueueID`, `UserID`, `RefID`, `FireAt`
                                         FROM `ReminderQueue`
                                         WHERE `Kind` = 'car_service' AND `Status` = 0) crn
                          WHERE crn.`UserID` = q.`UserID` AND crn.`RefID` = q.`RefID`
                            AND crn.`QueueID` > q.`QueueID` AND crn.`FireAt` <= UTC_TIMESTAMP()));

    UPDATE `ReminderQueue`
        SET `Status`     = 1,
            `ClaimToken` = _ClaimToken,
            `ClaimedAt`  = NOW(),
            `Attempts`   = `Attempts` + 1
        WHERE `Status` = 0
          -- UTC on both sides. FireAt is stored in UTC (58_ReminderQueue.sql); this
          -- compared it with NOW(), the SERVER's local time, so on a machine at
          -- UTC+2 every reminder went out two hours early (and late west of UTC).
          AND `FireAt` <= UTC_TIMESTAMP()
          AND `Attempts` < 3
        ORDER BY `FireAt`
        LIMIT 200;

    -- Set 0: the claimed work. Empty when there is nothing due, which is the
    -- normal case every minute of the day -- and an empty set is dropped by
    -- runProcedure, so the worker must read exit_code and not data[0].length.
    SELECT
        q.`QueueID`, q.`Kind`, q.`RefID`, q.`HouseholdID`, q.`UserID`,
        q.`FireAt`, q.`Channel`, q.`Attempts`,
        -- What the reminder is ABOUT, for the alert: the name as the family wrote
        -- it, which reads the same in every language (the alert's title is the
        -- translated part). The row is already one recipient's, so this shows them
        -- nothing they could not see.
        IFNULL(CASE q.`Kind`
            WHEN 'birthday' THEN bdp.`Name`
            WHEN 'birthday_today' THEN bdp.`Name`
            WHEN 'bill'     THEN bl.`Title`
            WHEN 'event'    THEN ev.`Title`
            WHEN 'habit'    THEN hb.`Title`
            WHEN 'warranty' THEN iv.`Name`
            WHEN 'service'  THEN CONCAT(sv.`Title`, ' - ', svi.`Name`)
            -- "Amoxicillin - Ana": the reminder may go to the caregiver, not the patient.
            WHEN 'medication' THEN CONCAT(md.`Name`, IF(IFNULL(mdp.`Name`, '') <> '', CONCAT(' - ', mdp.`Name`), ''))
            -- DB 50: what the chat reminder says ("Dentist tomorrow 9:00").
            WHEN 'message'  THEN LEFT(qm.`Body`, 255)
            -- DB 51: the note's title, or the start of its text when it has none.
            WHEN 'note'     THEN IF(IFNULL(qn.`Title`, '') <> '', LEFT(qn.`Title`, 255), LEFT(qn.`BodyText`, 120))
            -- DB 54: the day the period is expected, 'YYYY-MM-DD' -- the reminder's own
            -- local day (09:00 in her zone) plus the days before it was set to. No other
            -- text: the app words it, and nothing else about her cycle leaves the module.
            WHEN 'cycle'    THEN DATE_FORMAT(DATE_ADD(DATE(IFNULL(
                                     CONVERT_TZ(q.`FireAt`, 'UTC', IF(qu.`Timezone` = '', @@session.time_zone, qu.`Timezone`)),
                                     DATE_ADD(q.`FireAt`, INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND))),
                                 INTERVAL CAST(IF(IFNULL(qcs.`Value`, qck.`DefaultValue`) IN ('1', '2', '3'),
                                                  IFNULL(qcs.`Value`, qck.`DefaultValue`), '0') AS UNSIGNED) DAY), '%Y-%m-%d')
            -- DB 55: "Oil service - Our T-Roc", as the family wrote them.
            WHEN 'car_service' THEN CONCAT(qsv.`Title`, ' - ', qsc.`Name`)
        END, '') AS `Title`,
        -- DB 50: what the alert points at. A chat reminder's alert opens its chat, so
        -- it carries the ConversationID rather than the ReminderID. A note's (DB 51)
        -- RefID is already the NoteID, which is what its alert opens.
        -- DB 55: a car service's alert opens the car, so it carries the CarID.
        CASE q.`Kind`
            WHEN 'message' THEN IFNULL(qm.`ConversationID`, 0)
            WHEN 'car_service' THEN IFNULL(qsv.`CarID`, 0)
            ELSE q.`RefID`
        END AS `AlertRefID`
    FROM `ReminderQueue` q
    LEFT JOIN `Birthdays` bd ON q.`Kind` IN ('birthday', 'birthday_today') AND bd.`BirthdayID` = q.`RefID`
    -- DB 36: whose birthday, whose medication -- the person's name, as the family wrote it.
    LEFT JOIN `People`    bdp ON bdp.`PersonID` = bd.`PersonID`
    LEFT JOIN `Bills`     bl ON q.`Kind` = 'bill'     AND bl.`BillID`     = q.`RefID`
    LEFT JOIN `Events`    ev ON q.`Kind` = 'event'    AND ev.`EventID`    = q.`RefID`
    LEFT JOIN `Habits`    hb ON q.`Kind` = 'habit'    AND hb.`HabitID`    = q.`RefID`
    LEFT JOIN `InventoryItems`    iv  ON q.`Kind` = 'warranty' AND iv.`ItemID`    = q.`RefID`
    LEFT JOIN `InventoryServices` sv  ON q.`Kind` = 'service'  AND sv.`ServiceID` = q.`RefID`
    LEFT JOIN `InventoryItems`    svi ON svi.`ItemID` = sv.`ItemID`
    LEFT JOIN `Medications`       md  ON q.`Kind` = 'medication' AND md.`MedicationID` = q.`RefID`
    LEFT JOIN `People`            mdp ON mdp.`PersonID` = md.`ForPersonID`
    LEFT JOIN `MessageReminders`  qmr ON q.`Kind` = 'message' AND qmr.`ReminderID` = q.`RefID`
    LEFT JOIN `Messages`          qm  ON qm.`MessageID` = qmr.`MessageID`
    LEFT JOIN `Notes`             qn  ON q.`Kind` = 'note' AND qn.`NoteID` = q.`RefID`
    LEFT JOIN `Users`             qu  ON q.`Kind` = 'cycle' AND qu.`UserID` = q.`UserID`
    LEFT JOIN `ModuleSettings`    qcs ON q.`Kind` = 'cycle' AND qcs.`UserID` = q.`UserID`
                                     AND qcs.`ModuleKey` = 'cycle' AND qcs.`SettingKey` = 'remindDays'
    LEFT JOIN `ModuleSettingKeys` qck ON q.`Kind` = 'cycle' AND qck.`ModuleKey` = 'cycle' AND qck.`SettingKey` = 'remindDays'
    LEFT JOIN `CarServices`       qsv ON q.`Kind` = 'car_service' AND qsv.`ServiceID` = q.`RefID`
    LEFT JOIN `Cars`              qsc ON qsc.`CarID` = qsv.`CarID`
    WHERE q.`ClaimToken` = _ClaimToken AND q.`Status` = 1
    ORDER BY q.`FireAt`
    LIMIT 200;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
