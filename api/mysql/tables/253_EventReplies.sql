USE `naTerenu`;

-- "DOLAZIM / NE DOLAZIM" (RSVP; PLAN §4.7 step 2, §6 `EventReply`; task 16): ONE ROW PER (occurrence,
-- member) -- the occurrence is (EventID, OccurDate), its original day. The same idea as weAndMe's
-- two attendee tables: the answer is the MEMBER's (a child without an account), given by an adult.
--   Answer, Reason   "no" may need a reason (Events.RsvpReasonNeeded)
--   ByLevel          who answered: own (the member themself), full (a guardian), helper (pratnja:
--                    baka, djed -- PLAN §2.1 lets them), staff (the coach, for someone who phoned)
--   ByUserID, ByName who; an erase clears the id, the name stays (the club's record of that day)
-- A new answer replaces the old one (EventReplySet is the one writer). Task 17's attendance sheet
-- pre-fills "excused" from a "no" with its reason.
CREATE TABLE IF NOT EXISTS `EventReplies` (
    `EventID`     int(11) UNSIGNED NOT NULL,
    `OccurDate`   date NOT NULL,
    `MemberID`    int(11) UNSIGNED NOT NULL,
    `Answer`      enum('yes','no') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Reason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByLevel`     enum('own','full','helper','staff') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AnsweredAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`EventID`, `OccurDate`, `MemberID`),
    KEY `IX_EventReplies_Member` (`MemberID`, `OccurDate`),
    KEY `IX_EventReplies_By` (`ByUserID`),
    CONSTRAINT `FK_EventReplies_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventReplies_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
