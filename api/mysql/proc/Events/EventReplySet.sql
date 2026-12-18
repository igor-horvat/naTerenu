USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventReplySet`;
DELIMITER $$
CREATE PROCEDURE `EventReplySet`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE,             -- the occurrence (its original day)
    IN _MemberID  INT UNSIGNED,
    IN _Answer    VARCHAR(3),       -- yes | no
    IN _Reason    VARCHAR(300)      -- "no" may need one (Events.RsvpReasonNeeded)
)
MyProc:BEGIN
    -- "DOLAZIM / NE DOLAZIM" FOR ONE MEMBER (PLAN §4.7 step 2, §2.1; task 16) -- THE one writer of EventReplies. Who:
    --   the member themself ('own'), a GUARDIAN ('full') or a HELPER ('helper': baka, djed -- PLAN §2.1 lists RSVP among
    --   what a helper may do), by MemberAccessCheck, until the DEADLINE (the start less RsvpDeadlineHours);
    --   a writer of the event (EventWriteCheck: the board, the coach of its groups) for anybody on the list -- someone who
    --   phoned -- until the occurrence ENDS ('staff').
    -- The member must be on the occurrence's list (its day, its groups: EventOccMembersFill). In its order (calendarRules.ts
    -- replyDecision is the twin): 117712 (a 403) not yours to answer for, or not on the list | 117707 no such day |
    -- 117708 cancelled | 117709 RSVP off | 117713 a reason is needed | 117710 a parent after the deadline | 117711 the coach
    -- after the end. A new answer replaces the old one; who gave it and when are kept (ByLevel, ByUserID, ByName).
    -- Codes also: 117702 no such event | 117003 | 117004 | 117717 a bad answer.
    -- Sets: reply { EventID, OccurDate, MemberID, Answer, Reason, ByLevel, ByName, AnsweredAt }, event { EventID, ClubID },
    -- watchers (the member's adults: `events:changed`).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mybylevel VARCHAR(10) DEFAULT '';
    DECLARE mystaff, myrsvp, myneeded, mycancelled, myonlist TINYINT UNSIGNED DEFAULT 0;
    DECLARE mydeadline SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mystartutc, myendutc DATETIME DEFAULT NULL;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mygroups JSON DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('EventReplySet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT e.`ClubID`, e.`RsvpOn`, e.`RsvpDeadlineHours`, e.`RsvpReasonNeeded`, c.`Status`
        INTO myclub, myrsvp, mydeadline, myneeded, mystatus
        FROM `Events` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID` WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL LIMIT 1;
    IF myclub = 0 THEN
        SELECT 117702 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, mymemberclub);
    IF mymemberclub <> myclub OR mystatus NOT IN ('active', 'paused') THEN
        SET mylevel = '';
    END IF;
    SET mygroups = IFNULL((SELECT JSON_ARRAYAGG(eg.`GroupID`) FROM `EventGroups` eg WHERE eg.`EventID` = _EventID), JSON_ARRAY());
    CALL `EventWriteCheck`(_UserID, myclub, mygroups, mycode);
    SET mystaff = IF(mycode = 0, 1, 0);
    IF mylevel = '' AND mystaff = 0 THEN
        SELECT 117712 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Answer, '') NOT IN ('yes', 'no') THEN
        SELECT 117717 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccurrencesFill`(0, _EventID, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY);
    DELETE FROM `tmpEventOcc` WHERE NOT (`OccurDate` <=> _OccurDate);
    SELECT o.`Cancelled`, o.`StartUtc`, o.`EndUtc` INTO mycancelled, mystartutc, myendutc FROM `tmpEventOcc` o LIMIT 1;
    IF mystartutc IS NULL THEN
        SELECT 117707 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccMembersFill`();
    SET myonlist = IF(EXISTS (SELECT 1 FROM `tmpOccMembers` om WHERE om.`MemberID` = _MemberID), 1, 0);
    IF myonlist = 0 THEN
        SELECT 117712 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycancelled = 1 THEN
        SELECT 117708 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrsvp = 0 THEN
        SELECT 117709 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Answer = 'no' AND myneeded = 1 AND CHAR_LENGTH(myreason) < 2 THEN
        SELECT 117713 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel <> '' AND UTC_TIMESTAMP() < mystartutc - INTERVAL mydeadline HOUR THEN
        SET mybylevel = mylevel;
    ELSEIF mystaff = 1 AND UTC_TIMESTAMP() < myendutc THEN
        SET mybylevel = 'staff';
    ELSE
        SELECT IF(mylevel <> '' AND mystaff = 0, 117710, 117711) AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    INSERT INTO `EventReplies` (`EventID`, `OccurDate`, `MemberID`, `Answer`, `Reason`, `ByLevel`, `ByUserID`, `ByName`, `AnsweredAt`)
        VALUES (_EventID, _OccurDate, _MemberID, _Answer, myreason, mybylevel, _UserID, myname, NOW())
        ON DUPLICATE KEY UPDATE `Answer` = _Answer, `Reason` = myreason, `ByLevel` = mybylevel, `ByUserID` = _UserID, `ByName` = myname, `AnsweredAt` = NOW();
    COMMIT;
    SELECT 'reply' AS _set, r.`EventID`, r.`OccurDate`, r.`MemberID`, r.`Answer`, r.`Reason`, r.`ByLevel`, r.`ByName`, r.`AnsweredAt`
        FROM `EventReplies` r WHERE r.`EventID` = _EventID AND r.`OccurDate` = _OccurDate AND r.`MemberID` = _MemberID;
    SELECT 'event' AS _set, _EventID AS `EventID`, myclub AS `ClubID`;
    SELECT 'watchers' AS _set, x.`UserID`
    FROM (
        SELECT p.`UserID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL WHERE m.`MemberID` = _MemberID
        UNION
        SELECT g.`AdultUserID` FROM `ClubMembers` m INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL WHERE m.`MemberID` = _MemberID
    ) x
    WHERE mystatus IN ('active', 'paused');
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
