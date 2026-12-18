USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventCancel`;
DELIMITER $$
CREATE PROCEDURE `EventCancel`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _Scope     VARCHAR(10),     -- one | following | all
    IN _OccurDate DATE,            -- the occurrence (its original day) for 'one' and 'following'
    IN _Reason    VARCHAR(200)     -- "Teren pod vodom" (at least 2 characters)
)
MyProc:BEGIN
    -- "TRENING OTKAZAN" WITH ONE TAP (PLAN §4.7 step 3; task 16): one occurrence of a series (an EventExceptions row,
    -- Cancelled), this and the following (the series ends the day before; a copy from that day on is made, cancelled,
    -- SplitFromEventID = this one, and that day's and later exceptions and replies move to it), or the whole event
    -- (Events.CancelledAt). The occurrences stay visible as "Otkazano" with the reason; the RSVP reminders still owed are
    -- withdrawn; the group hears AT ONCE (EventNotify: alerts + mails to those without the app; nothing in setup).
    -- WHO: EventWriteCheck on the event's groups. Undone by EventRestore.
    -- Codes: 117702 | 117701 | 117003 | 117004 | 117707 not a day of the series | 117716 already cancelled |
    -- 117717 a bad scope | 117718 no reason.
    -- Sets: event { EventID (the cancelled part), ClubID, Scope }, alerts, mails, notice, watchers.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mynew INT UNSIGNED DEFAULT 0;
    DECLARE mystart, myend, mycancelled DATETIME DEFAULT NULL;
    DECLARE myrepeat, myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE myuntil, myday, mytoday DATE DEFAULT NULL;
    DECLARE myscope VARCHAR(10) DEFAULT '';
    DECLARE mygroups JSON DEFAULT NULL;
    DECLARE myreason VARCHAR(200) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 200);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('EventCancel: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT e.`ClubID`, e.`StartLocal`, e.`EndLocal`, e.`RepeatDays`, e.`RepeatUntil`, e.`CancelledAt`
        INTO myclub, mystart, myend, myrepeat, myuntil, mycancelled
        FROM `Events` e WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL LIMIT 1;
    IF myclub = 0 THEN
        SELECT 117702 AS exit_code; LEAVE MyProc;
    END IF;
    SET mygroups = IFNULL((SELECT JSON_ARRAYAGG(eg.`GroupID`) FROM `EventGroups` eg WHERE eg.`EventID` = _EventID), JSON_ARRAY());
    CALL `EventWriteCheck`(_UserID, myclub, mygroups, mycode);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 117702, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET myscope = IFNULL(_Scope, '');
    IF myscope NOT IN ('one', 'following', 'all') THEN
        SELECT 117717 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 2 THEN
        SELECT 117718 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycancelled IS NOT NULL THEN
        SELECT 117716 AS exit_code; LEAVE MyProc;
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    IF myrepeat = 0 THEN
        SET myscope = 'all';
    END IF;
    IF myscope IN ('one', 'following') THEN
        IF _OccurDate IS NULL OR _OccurDate < DATE(mystart) OR _OccurDate > myuntil OR (myrepeat & (1 << WEEKDAY(_OccurDate))) = 0 THEN
            SELECT 117707 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF myscope = 'following' THEN
        SET myday = DATE(mystart), myhas = 0;
        WHILE myday < _OccurDate AND myday < DATE(mystart) + INTERVAL 7 DAY AND myhas = 0 DO
            IF (myrepeat & (1 << WEEKDAY(myday))) <> 0 THEN
                SET myhas = 1;
            END IF;
            SET myday = myday + INTERVAL 1 DAY;
        END WHILE;
        IF myhas = 0 THEN
            SET myscope = 'all';
        END IF;
    END IF;
    IF myscope = 'one' AND EXISTS (SELECT 1 FROM `EventExceptions` x WHERE x.`EventID` = _EventID AND x.`OccurDate` = _OccurDate AND x.`Cancelled` = 1) THEN
        SELECT 117716 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myscope = 'one' THEN
        INSERT INTO `EventExceptions` (`EventID`, `OccurDate`, `Cancelled`, `CancelReason`, `ChangedByUserID`, `ChangedAt`)
            VALUES (_EventID, _OccurDate, 1, myreason, _UserID, NOW())
            ON DUPLICATE KEY UPDATE `Cancelled` = 1, `CancelReason` = myreason, `ChangedByUserID` = _UserID, `ChangedAt` = NOW();
        UPDATE `Events` SET `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW() WHERE `EventID` = _EventID;
        CALL `EventRemindersDrop`(_EventID, _OccurDate, _OccurDate);
        CALL `EventNotify`(_EventID, _OccurDate, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY, _UserID, 'cancelled', 0, myreason);
        SET mynew = _EventID;
    ELSEIF myscope = 'following' THEN
        INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceID`, `PlaceText`, `StartLocal`, `EndLocal`, `MeetMinutes`, `RepeatDays`, `RepeatUntil`,
                `RsvpOn`, `RsvpDeadlineHours`, `RsvpReasonNeeded`, `Note`, `Opponent`, `SplitFromEventID`, `CancelledAt`, `CancelReason`,
                `CancelledByUserID`, `CreatedByUserID`)
            SELECT e.`ClubID`, e.`Kind`, e.`Title`, e.`PlaceID`, e.`PlaceText`, TIMESTAMP(_OccurDate, TIME(e.`StartLocal`)),
                TIMESTAMP(_OccurDate, TIME(e.`StartLocal`)) + INTERVAL TIMESTAMPDIFF(MINUTE, e.`StartLocal`, e.`EndLocal`) MINUTE,
                e.`MeetMinutes`, e.`RepeatDays`, e.`RepeatUntil`, e.`RsvpOn`, e.`RsvpDeadlineHours`, e.`RsvpReasonNeeded`, e.`Note`, e.`Opponent`,
                _EventID, NOW(), myreason, _UserID, _UserID
            FROM `Events` e WHERE e.`EventID` = _EventID;
        SET mynew = LAST_INSERT_ID();
        INSERT INTO `EventGroups` (`EventID`, `GroupID`) SELECT mynew, eg.`GroupID` FROM `EventGroups` eg WHERE eg.`EventID` = _EventID;
        UPDATE `Events` SET `RepeatUntil` = _OccurDate - INTERVAL 1 DAY, `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW() WHERE `EventID` = _EventID;
        UPDATE `EventExceptions` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;
        UPDATE `EventReplies` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;
        -- task 17: the attendance sheets of those days go with them (their change log follows the rows)
        UPDATE `Attendance` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;
        CALL `EventRemindersDrop`(_EventID, _OccurDate, '9999-12-31');
        CALL `EventNotify`(mynew, NULL, _OccurDate, _OccurDate + INTERVAL 366 DAY, _UserID, 'cancelled', 1, myreason);
    ELSE
        UPDATE `Events` SET `CancelledAt` = NOW(), `CancelReason` = myreason, `CancelledByUserID` = _UserID, `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW()
            WHERE `EventID` = _EventID;
        CALL `EventRemindersDrop`(_EventID, '1000-01-01', '9999-12-31');
        CALL `EventNotify`(_EventID, NULL, mytoday, mytoday + INTERVAL 366 DAY, _UserID, 'cancelled', IF(myrepeat > 0, 1, 0), myreason);
        SET mynew = _EventID;
    END IF;
    COMMIT;
    SELECT 'event' AS _set, mynew AS `EventID`, myclub AS `ClubID`, myscope AS `Scope`;
    CALL `EventWatchersSelect`(mynew);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
