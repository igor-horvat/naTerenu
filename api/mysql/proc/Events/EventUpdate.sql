USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventUpdate`;
DELIMITER $$
CREATE PROCEDURE `EventUpdate`(
    IN _UserID            INT UNSIGNED,
    IN _EventID           INT UNSIGNED,
    IN _Scope             VARCHAR(10),        -- one | following | all
    IN _OccurDate         DATE,               -- the occurrence (its ORIGINAL day) for 'one' and 'following'
    IN _Kind              VARCHAR(12),
    IN _Title             VARCHAR(120),
    IN _GroupIDs          JSON,
    IN _PlaceID           INT UNSIGNED,
    IN _PlaceText         VARCHAR(120),
    IN _StartLocal        DATETIME,
    IN _EndLocal          DATETIME,
    IN _MeetMinutes       SMALLINT UNSIGNED,
    IN _RepeatDays        TINYINT UNSIGNED,
    IN _RepeatUntil       DATE,
    IN _RsvpOn            TINYINT UNSIGNED,
    IN _RsvpDeadlineHours SMALLINT UNSIGNED,
    IN _RsvpReasonNeeded  TINYINT UNSIGNED,
    IN _Note              VARCHAR(1000),
    IN _Opponent          VARCHAR(120)
)
MyProc:BEGIN
    -- CHANGE AN EVENT (PLAN §4.7 step 3; task 16), in one of three scopes:
    --   one        ONE OCCURRENCE of a series: its time (at most 7 days away: 117715), place and note, kept as an
    --              EventExceptions row by its original day (only what differs from the series is kept); the other fields
    --              are the series'. For a single event "this one" is the event: its time, place and note change.
    --   following  "THIS AND THE FOLLOWING": the series ends the day before (RepeatUntil) and a NEW event with the data
    --              given starts on that day (or up to 7 days later), SplitFromEventID = this one; the exceptions and replies
    --              of that day and later move to it. With nothing of the series before that day it is 'all'.
    --   all        the whole event: every field (the exceptions and replies stay, by their days).
    -- WHO: EventWriteCheck on the event's groups AND the new ones (a coach cannot move an event out of, or into, another
    -- coach's group). A changed TIME or PLACE of an occurrence still to come reaches the group at once (EventNotify:
    -- alerts + mails); a changed time or RSVP drops the RSVP reminders still owed (the next hourly run queues them anew).
    -- Codes: 117702 no such event of a club of yours | 117701 not your groups | 117003 | 117004 | 117707 not a day of
    -- the series | 117715 moved too far | 117703 | 117704 | 117705 | 117706 | 117717.
    -- Sets: event { EventID (the new one for 'following'), ClubID, Scope }, alerts, mails, notice, clashes, watchers.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mynew INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(12) DEFAULT '';
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myplace, mynewplace, myxplace, myoldplace INT UNSIGNED DEFAULT NULL;
    DECLARE myplacetext, mynewplacetext, myxplacetext, myoldplacetext VARCHAR(120) DEFAULT '';
    DECLARE mystart, myend, myxstart, myxend, myoldstart, myoldend, mydefstart, myxs, myxe DATETIME DEFAULT NULL;
    DECLARE mymeet SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE myrepeat, myrsvp, myreasonneeded, myxplaceset, myps, myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE mydeadline SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myuntil, myday, mytoday DATE DEFAULT NULL;
    DECLARE mynote, myxnote, myxn VARCHAR(1000) DEFAULT NULL;
    DECLARE myopponent VARCHAR(120) DEFAULT '';
    DECLARE mycancelled DATETIME DEFAULT NULL;
    DECLARE mycancelreason VARCHAR(200) DEFAULT '';
    DECLARE mycancelledby INT UNSIGNED DEFAULT NULL;
    DECLARE myscope VARCHAR(10) DEFAULT '';
    DECLARE mygroups JSON DEFAULT NULL;
    DECLARE mylen INT DEFAULT 0;
    DECLARE myschedule, myplacechg, myrsvpchg TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('EventUpdate: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT e.`ClubID`, e.`Kind`, e.`Title`, e.`PlaceID`, e.`PlaceText`, e.`StartLocal`, e.`EndLocal`, e.`MeetMinutes`, e.`RepeatDays`, e.`RepeatUntil`,
           e.`RsvpOn`, e.`RsvpDeadlineHours`, e.`RsvpReasonNeeded`, e.`Note`, e.`Opponent`, e.`CancelledAt`, e.`CancelReason`, e.`CancelledByUserID`
        INTO myclub, mykind, mytitle, myplace, myplacetext, mystart, myend, mymeet, myrepeat, myuntil,
             myrsvp, mydeadline, myreasonneeded, mynote, myopponent, mycancelled, mycancelreason, mycancelledby
        FROM `Events` e WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL LIMIT 1;
    IF myclub = 0 THEN
        SELECT 117702 AS exit_code; LEAVE MyProc;
    END IF;
    SET mygroups = IFNULL((SELECT JSON_ARRAYAGG(eg.`GroupID`) FROM `EventGroups` eg WHERE eg.`EventID` = _EventID), JSON_ARRAY());
    SET myscope = IFNULL(_Scope, '');
    IF myscope NOT IN ('one', 'following', 'all') THEN
        SELECT 117717 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventWriteCheck`(_UserID, myclub, IF(myscope = 'one', mygroups, JSON_MERGE_PRESERVE(mygroups, IFNULL(_GroupIDs, JSON_ARRAY()))), mycode);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 117702, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mylen = TIMESTAMPDIFF(MINUTE, mystart, myend);
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    -- a single event has one occurrence: "this one" is the event's time, place and note; everything else stays
    IF myrepeat = 0 AND myscope = 'one' THEN
        SET _Kind = mykind, _Title = mytitle, _GroupIDs = mygroups, _MeetMinutes = mymeet, _RepeatDays = 0, _RepeatUntil = NULL,
            _RsvpOn = myrsvp, _RsvpDeadlineHours = mydeadline, _RsvpReasonNeeded = myreasonneeded, _Opponent = myopponent;
    END IF;
    IF myrepeat = 0 THEN
        SET myscope = 'all';
    END IF;
    IF myscope IN ('one', 'following') THEN
        IF _OccurDate IS NULL OR _OccurDate < DATE(mystart) OR _OccurDate > myuntil OR (myrepeat & (1 << WEEKDAY(_OccurDate))) = 0 THEN
            SELECT 117707 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF myscope = 'following' THEN
        -- nothing of the series before that day: the change is the whole series'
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

    IF myscope = 'one' THEN
        -- ---- ONE OCCURRENCE OF A SERIES ------------------------------------------------------------------------
        IF _StartLocal IS NULL OR _EndLocal IS NULL OR TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal) <= 0
           OR TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal) > 20160 THEN
            SELECT 117705 AS exit_code; LEAVE MyProc;
        END IF;
        IF ABS(DATEDIFF(DATE(_StartLocal), _OccurDate)) > 7 THEN
            SELECT 117715 AS exit_code; LEAVE MyProc;
        END IF;
        IF IFNULL(_PlaceID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = _PlaceID AND p.`ClubID` = myclub) THEN
            SELECT 117704 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT x.`StartLocal`, x.`EndLocal`, x.`PlaceSet`, x.`PlaceID`, x.`PlaceText`, x.`Note`
            INTO myxstart, myxend, myxplaceset, myxplace, myxplacetext, myxnote
            FROM `EventExceptions` x WHERE x.`EventID` = _EventID AND x.`OccurDate` = _OccurDate LIMIT 1;
        SET mydefstart = TIMESTAMP(_OccurDate, TIME(mystart));
        SET myoldstart = IFNULL(myxstart, mydefstart);
        SET myoldend = IF(myxstart IS NOT NULL, IFNULL(myxend, myxstart + INTERVAL mylen MINUTE), mydefstart + INTERVAL mylen MINUTE);
        SET myoldplace = IF(myxplaceset = 1, myxplace, myplace), myoldplacetext = IF(myxplaceset = 1, myxplacetext, myplacetext);
        SET mynewplace = NULLIF(_PlaceID, 0);
        SET mynewplacetext = IF(mynewplace IS NULL, LEFT(TRIM(IFNULL(_PlaceText, '')), 120), '');
        SET myschedule = IF(myoldstart <=> _StartLocal AND myoldend <=> _EndLocal, 0, 1);
        SET myplacechg = IF(myoldplace <=> mynewplace AND myoldplacetext = mynewplacetext, 0, 1);
        -- only what differs from the series is kept
        SET myxs = IF(_StartLocal = mydefstart AND TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal) = mylen, NULL, _StartLocal);
        SET myxe = IF(myxs IS NULL, NULL, _EndLocal);
        SET myps = IF(mynewplace <=> myplace AND mynewplacetext = myplacetext, 0, 1);
        SET myxn = IF(LEFT(TRIM(IFNULL(_Note, '')), 1000) = mynote, NULL, LEFT(TRIM(IFNULL(_Note, '')), 1000));
        START TRANSACTION;
        INSERT INTO `EventExceptions` (`EventID`, `OccurDate`, `StartLocal`, `EndLocal`, `PlaceSet`, `PlaceID`, `PlaceText`, `Note`, `ChangedByUserID`, `ChangedAt`)
            VALUES (_EventID, _OccurDate, myxs, myxe, myps, IF(myps = 1, mynewplace, NULL), IF(myps = 1, mynewplacetext, ''), myxn, _UserID, NOW())
            ON DUPLICATE KEY UPDATE `StartLocal` = myxs, `EndLocal` = myxe, `PlaceSet` = myps, `PlaceID` = IF(myps = 1, mynewplace, NULL),
                `PlaceText` = IF(myps = 1, mynewplacetext, ''), `Note` = myxn, `ChangedByUserID` = _UserID, `ChangedAt` = NOW();
        DELETE FROM `EventExceptions`
            WHERE `EventID` = _EventID AND `OccurDate` = _OccurDate AND `Cancelled` = 0 AND `StartLocal` IS NULL AND `PlaceSet` = 0 AND `Note` IS NULL;
        UPDATE `Events` SET `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW() WHERE `EventID` = _EventID;
        IF myschedule = 1 THEN
            CALL `EventRemindersDrop`(_EventID, _OccurDate, _OccurDate);
        END IF;
        IF myschedule = 1 OR myplacechg = 1 THEN
            CALL `EventNotify`(_EventID, _OccurDate, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY, _UserID, 'changed', 0, '');
        END IF;
        COMMIT;
        SET mynew = _EventID;
    ELSE
        CALL `EventDataCheck`(myclub, _EventID, _Kind, _GroupIDs, _PlaceID, _StartLocal, _EndLocal, _MeetMinutes, _RepeatDays, _RepeatUntil,
                              _RsvpDeadlineHours, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        IF myscope = 'following' AND (DATE(_StartLocal) < _OccurDate OR DATE(_StartLocal) > _OccurDate + INTERVAL 7 DAY) THEN
            SELECT 117715 AS exit_code; LEAVE MyProc;
        END IF;
        SET mynewplace = NULLIF(_PlaceID, 0);
        SET mynewplacetext = IF(mynewplace IS NULL, LEFT(TRIM(IFNULL(_PlaceText, '')), 120), '');
        IF myscope = 'following' THEN
            -- the rest of the series against the new one: the same wall-clock time, length, days and end?
            SET myschedule = IF(TIME(mystart) = TIME(_StartLocal) AND DATE(_StartLocal) = _OccurDate AND mylen = TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal)
                                AND myrepeat <=> IFNULL(_RepeatDays, 0) AND myuntil <=> IF(IFNULL(_RepeatDays, 0) = 0, NULL, _RepeatUntil), 0, 1);
        ELSE
            SET myschedule = IF(mystart <=> _StartLocal AND myend <=> _EndLocal AND myrepeat <=> IFNULL(_RepeatDays, 0)
                                AND myuntil <=> IF(IFNULL(_RepeatDays, 0) = 0, NULL, _RepeatUntil), 0, 1);
        END IF;
        SET myplacechg = IF(myplace <=> mynewplace AND myplacetext = mynewplacetext, 0, 1);
        SET myrsvpchg = IF(myrsvp <=> IF(IFNULL(_RsvpOn, 0) = 1, 1, 0) AND mydeadline <=> IFNULL(_RsvpDeadlineHours, 0), 0, 1);
        SET mytitle = LEFT(TRIM(IFNULL(_Title, '')), 120);
        IF mytitle = '' THEN
            SET mytitle = LEFT(CONCAT(ELT(FIELD(_Kind, 'training', 'match', 'tournament', 'camp', 'meeting', 'other'), 'Trening', 'Utakmica', 'Turnir', 'Kamp', 'Sastanak', 'Događaj'),
                ' ', IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ' + ')
                             FROM `ClubGroups` g INNER JOIN JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j ON j.`id` = g.`GroupID`), ''),
                IF(_Kind = 'match' AND TRIM(IFNULL(_Opponent, '')) <> '', CONCAT(' – ', TRIM(_Opponent)), '')), 120);
        END IF;
        START TRANSACTION;
        IF myscope = 'following' THEN
            -- ---- THIS AND THE FOLLOWING: a new series from that day; the old one ends the day before -----------------
            INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceID`, `PlaceText`, `StartLocal`, `EndLocal`, `MeetMinutes`, `RepeatDays`, `RepeatUntil`,
                    `RsvpOn`, `RsvpDeadlineHours`, `RsvpReasonNeeded`, `Note`, `Opponent`, `SplitFromEventID`, `CancelledAt`, `CancelReason`,
                    `CancelledByUserID`, `CreatedByUserID`)
                VALUES (myclub, _Kind, mytitle, mynewplace, mynewplacetext, _StartLocal, _EndLocal, NULLIF(_MeetMinutes, 0), IFNULL(_RepeatDays, 0),
                    IF(IFNULL(_RepeatDays, 0) = 0, NULL, _RepeatUntil), IF(IFNULL(_RsvpOn, 0) = 1, 1, 0), IFNULL(_RsvpDeadlineHours, 0),
                    IF(IFNULL(_RsvpReasonNeeded, 0) = 1, 1, 0), LEFT(TRIM(IFNULL(_Note, '')), 1000), IF(_Kind = 'match', LEFT(TRIM(IFNULL(_Opponent, '')), 120), ''),
                    _EventID, mycancelled, mycancelreason, mycancelledby, _UserID);
            SET mynew = LAST_INSERT_ID();
            INSERT IGNORE INTO `EventGroups` (`EventID`, `GroupID`)
                SELECT mynew, j.`id` FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
            UPDATE `Events` SET `RepeatUntil` = _OccurDate - INTERVAL 1 DAY, `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW() WHERE `EventID` = _EventID;
            UPDATE `EventExceptions` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;
            UPDATE `EventReplies` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;
            -- task 17: the attendance sheets of those days go with them (their change log follows the rows)
            UPDATE `Attendance` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;
            CALL `EventRemindersDrop`(_EventID, _OccurDate, '9999-12-31');
            IF myschedule = 1 OR myplacechg = 1 THEN
                CALL `EventNotify`(mynew, NULL, _OccurDate, _OccurDate + INTERVAL 366 DAY, _UserID, 'changed', IF(IFNULL(_RepeatDays, 0) > 0, 1, 0), '');
            END IF;
        ELSE
            -- ---- THE WHOLE EVENT ----------------------------------------------------------------------------------
            UPDATE `Events`
                SET `Kind` = _Kind, `Title` = mytitle, `PlaceID` = mynewplace, `PlaceText` = mynewplacetext, `StartLocal` = _StartLocal,
                    `EndLocal` = _EndLocal, `MeetMinutes` = NULLIF(_MeetMinutes, 0), `RepeatDays` = IFNULL(_RepeatDays, 0),
                    `RepeatUntil` = IF(IFNULL(_RepeatDays, 0) = 0, NULL, _RepeatUntil), `RsvpOn` = IF(IFNULL(_RsvpOn, 0) = 1, 1, 0),
                    `RsvpDeadlineHours` = IFNULL(_RsvpDeadlineHours, 0), `RsvpReasonNeeded` = IF(IFNULL(_RsvpReasonNeeded, 0) = 1, 1, 0),
                    `Note` = LEFT(TRIM(IFNULL(_Note, '')), 1000), `Opponent` = IF(_Kind = 'match', LEFT(TRIM(IFNULL(_Opponent, '')), 120), ''),
                    `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW()
                WHERE `EventID` = _EventID;
            DELETE eg FROM `EventGroups` eg
                WHERE eg.`EventID` = _EventID
                  AND NOT EXISTS (SELECT 1 FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j WHERE j.`id` = eg.`GroupID`);
            INSERT IGNORE INTO `EventGroups` (`EventID`, `GroupID`)
                SELECT _EventID, j.`id` FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
            IF myschedule = 1 OR myrsvpchg = 1 THEN
                CALL `EventRemindersDrop`(_EventID, '1000-01-01', '9999-12-31');
            END IF;
            IF myschedule = 1 OR myplacechg = 1 THEN
                CALL `EventNotify`(_EventID, NULL, mytoday, mytoday + INTERVAL 366 DAY, _UserID, 'changed', IF(IFNULL(_RepeatDays, 0) > 0, 1, 0), '');
            END IF;
            SET mynew = _EventID;
        END IF;
        COMMIT;
    END IF;
    SELECT 'event' AS _set, mynew AS `EventID`, myclub AS `ClubID`, myscope AS `Scope`;
    CALL `EventClashesSelect`(mynew);
    CALL `EventWatchersSelect`(mynew);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
