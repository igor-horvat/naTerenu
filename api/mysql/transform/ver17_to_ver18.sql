-- naTerenu DB v17 -> v18  GLAS KLUBA, FIRST STEP: POLLS AND THE REGISTER OF DECISIONS (task 24; PLAN §4.15, §5.10, §6 `Poll`,
--                          `PollOption`, `PollAnswer`, `Decision`, `DecisionFile`, `DecisionCounter`, §9 question 27)
--
-- Adds: Polls (a quick poll to an audience: ALWAYS ADVISORY -- "Anketa: savjetodavno, nije odluka kluba"), PollTargets (its
--       sections or groups), PollOptions (2..10, each with its TALLY), PollRecipients (who it went to, FIXED WHEN ASKED: ONE ROW
--       PER ACCOUNT -- a guardian of two children answers once -- with AnsweredAt), PollAnswers (WHO CHOSE WHAT, ONLY FOR A NAMED
--       POLL: an anonymous poll writes no row here, so nothing links an account to an option); Decisions (the numbered register
--       of decisions: NEVER EDITED -- a correction or a repeal is a new decision naming the old one), DecisionFiles (the signed
--       minutes as a scan: S3 prefix decisions/<ClubID>/, swept when no row points at it; append-only), DecisionCounters (the
--       locked counter row per club and year: numbers with no gaps); Notifications.Type + poll.
-- A poll in a CHAT stays the chat's message poll (MessagePolls, task 18). Phase 3's binding votes (decision types, the voter
-- roll, ballots apart from identity, quorum, the audit chain) are NOT here: Decisions gets a TypeID then.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver17_to_ver18.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enum widened by appending, a guarded version row).

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll') NOT NULL;

-- A POLL TO AN AUDIENCE (anketa; PLAN §4.15 "Polls", §6 `Poll`, §9 question 27; task 24). ALWAYS ADVISORY: without a clause in
-- the statute an app vote is a consultation (Zakon o udrugama čl. 13(3); RESEARCH §5.2), so the poll, its alert, its results
-- and its Excel all say "Anketa: savjetodavno, nije odluka kluba". The first version has no binding vote (Phase 3).
-- Who asks (PollWriteCheck = the announcements' rule, ClubAnnouncementWriteCheck): the president and the secretary anyone in
-- the club; a coach / team manager their OWN groups (never the board). Only an ACTIVE club asks (nothing in setup: 117009).
-- Who it reaches (PollAudienceFill): the announcements' audience rule WITHOUT helpers (pratnja do not get polls: PLAN §2.1) and
-- without the club's typed contacts (an answer needs an account); never the author. FIXED WHEN ASKED (PollRecipients).
--   Question / Multiple (1 = several answers) / Anonymous (1 = no link from an account to its choice is stored)
--   ResultsWhen  answered (a recipient sees the counts once they have answered) | closed (only after it closes); the author
--                and the president / secretary see the counts all along -- and, for a NAMED poll only, who chose what
--   ClosesAt     a UTC instant (the asker picks it: up to 90 days); ClosedAt = closed earlier by hand (PollClose)
-- An erase clears the user ids; AuthorName stays (the club's record of what was asked).
CREATE TABLE IF NOT EXISTS `Polls` (
    `PollID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `AuthorUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `AuthorName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AuthorRole`      enum('president','secretary','coach','team_manager') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Question`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Scope`           enum('club','sections','groups') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ToParents`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToPlayers`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToCoaches`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToBoard`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Multiple`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Anonymous`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ResultsWhen`     enum('answered','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'answered',
    `ClosesAt`        datetime NOT NULL,
    `RecipientCount`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`       datetime NOT NULL,
    `ClosedAt`        datetime NULL DEFAULT NULL,
    `ClosedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ClosedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`PollID`),
    KEY `IX_Polls_Club` (`ClubID`, `CreatedAt`),
    KEY `IX_Polls_Author` (`AuthorUserID`),
    KEY `IX_Polls_ClosedBy` (`ClosedByUserID`),
    CONSTRAINT `FK_Polls_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The sections or groups a poll's Scope names (task 24): one row each; 'club' has none (as ClubAnnouncementTargets).
CREATE TABLE IF NOT EXISTS `PollTargets` (
    `PollID`  int(11) UNSIGNED NOT NULL,
    `Kind`    enum('section','group') COLLATE utf8mb4_unicode_ci NOT NULL,
    `RefID`   int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`PollID`, `Kind`, `RefID`),
    KEY `IX_PollTargets_Ref` (`Kind`, `RefID`),
    CONSTRAINT `FK_PollTargets_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A poll's options (task 24; PLAN §6 `PollOption`): 2..10, in the asker's order. Votes = THE TALLY: every answer adds 1 to each
-- option it chose (PollAnswerSet, the one writer), named or anonymous alike -- so the results never need a link from an account
-- to an option, and an erased account's answer still counts.
CREATE TABLE IF NOT EXISTS `PollOptions` (
    `OptionID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`     int(11) UNSIGNED NOT NULL,
    `Sort`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Label`      varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Votes`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`OptionID`),
    KEY `IX_PollOptions_Poll` (`PollID`, `Sort`),
    CONSTRAINT `FK_PollOptions_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHO A POLL WENT TO (task 24; PLAN §4.15 step 2 "one answer per account", §9 question 27): ONE ROW PER ACCOUNT, fixed when it is
-- asked by PollAudienceFill -- a guardian of two children in the audience is ONE row (Via names both), so they answer once, as
-- themself. AnsweredAt is set ONCE by PollAnswerSet under this row's lock: a second answer is refused (117969), also in parallel.
--   Kinds  parent (a FULL guardian) | player (the member's own account) | coach | board -- never a helper, never a typed contact
--   Via    the members through whom they were reached: [{ MemberID, PersonID, Name, Relation }] (Home's filter per person)
-- HOLDS NO CHOICE: for an anonymous poll this row and the options' tally are all there is. An erase clears UserID and Via.
CREATE TABLE IF NOT EXISTS `PollRecipients` (
    `RecipientID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`       int(11) UNSIGNED NOT NULL,
    `UserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `Kinds`        set('parent','player','coach','board') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Via`          json NULL,
    `Push`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `AnsweredAt`   datetime NULL DEFAULT NULL,
    PRIMARY KEY (`RecipientID`),
    UNIQUE KEY `UK_PollRecipients_User` (`PollID`, `UserID`),
    KEY `IX_PollRecipients_Mine` (`UserID`, `PollID`),
    CONSTRAINT `FK_PollRecipients_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHO CHOSE WHAT -- A NAMED POLL ONLY (task 24; PLAN §6 `PollAnswer`): one row per (account, option chosen); the author and the
-- president / secretary read the names (never a contact). AN ANONYMOUS POLL NEVER WRITES HERE (PollAnswerSet; glas.spec.ts and
-- glas.db.spec.ts hold it to that): no column anywhere links an account to an option of an anonymous poll. Never changed (an
-- answer is final); an erase clears UserID and Name and keeps the row (the tally stays).
CREATE TABLE IF NOT EXISTS `PollAnswers` (
    `AnswerID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`     int(11) UNSIGNED NOT NULL,
    `OptionID`   int(11) UNSIGNED NOT NULL,
    `UserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`AnswerID`),
    UNIQUE KEY `UK_PollAnswers_One` (`PollID`, `UserID`, `OptionID`),
    KEY `IX_PollAnswers_User` (`UserID`),
    KEY `IX_PollAnswers_Option` (`OptionID`),
    CONSTRAINT `FK_PollAnswers_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_PollAnswers_Options`
        FOREIGN KEY (`OptionID`) REFERENCES `PollOptions` (`OptionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE REGISTER OF DECISIONS (knjiga odluka; PLAN §4.15 "The register of decisions", §6 `Decision`; task 24): every decision of the
-- club's bodies, entered by the secretary or the president, NUMBERED PER YEAR WITH NO GAPS (7/2027) and NEVER EDITED: no proc
-- updates or deletes a row (glas.spec.ts scans every proc; the only exception is AdminUserErase clearing EnteredByUserID). A
-- correction or a repeal is a NEW decision that names the old one (ReplacesDecisionID + ReplaceKind); the old one then shows
-- "zamijenjena odlukom 9/2027" -- worked out from the newer row, so the old row is never touched. One replacement per decision
-- (UK_Decisions_Replaces: the next correction names the newest).
--   Year / Number   the year of the DECISION'S DATE (SessionDate) and the next number of that year from DecisionCounters,
--                   taken inside the entering transaction (DecisionNumberNext): parallel entries wait and get consecutive
--                   numbers; a rollback takes its number back
--   Body            assembly (skupština) | board (upravni odbor) | president (predsjednik)
--   SessionDate / Session   the day it was made and the session's name ("3. sjednica Upravnog odbora")
--   Visibility      board (the president, the treasurer, the secretary) | members (also every member, the members' full
--                   guardians and the club's staff: the app's ☰ › Odluke)
--   PollID          the poll that advised it (optional; a poll of the same club)
--   EnteredAt       a UTC instant
-- Phase 3 adds a TypeID (DecisionType: binding / advisory, quorum, majority) -- a nullable column then.
CREATE TABLE IF NOT EXISTS `Decisions` (
    `DecisionID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`              int(11) UNSIGNED NOT NULL,
    `Year`                smallint(5) UNSIGNED NOT NULL,
    `Number`              int(11) UNSIGNED NOT NULL,
    `Body`                enum('assembly','board','president') COLLATE utf8mb4_unicode_ci NOT NULL,
    `SessionDate`         date NOT NULL,
    `Session`             varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Title`               varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Text`                text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Visibility`          enum('board','members') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'board',
    `PollID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `ReplacesDecisionID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ReplaceKind`         enum('','correction','repeal') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredByRole`       enum('president','secretary') COLLATE utf8mb4_unicode_ci NOT NULL,
    `EnteredAt`           datetime NOT NULL,
    PRIMARY KEY (`DecisionID`),
    UNIQUE KEY `UK_Decisions_Number` (`ClubID`, `Year`, `Number`),
    UNIQUE KEY `UK_Decisions_Replaces` (`ReplacesDecisionID`),
    KEY `IX_Decisions_Club` (`ClubID`, `SessionDate`),
    KEY `IX_Decisions_Poll` (`PollID`),
    KEY `IX_Decisions_EnteredBy` (`EnteredByUserID`),
    CONSTRAINT `FK_Decisions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Decisions_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Decisions_Replaces`
        FOREIGN KEY (`ReplacesDecisionID`) REFERENCES `Decisions` (`DecisionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A decision's attachments (task 24; PLAN §6 `DecisionFile`): the signed minutes as a scan, a PDF or a picture (sniffed), at most
-- 10, 20 MB each, stored PRIVATELY at decisions/<ClubID>/<uuid>.<ext> and streamed only through the API to whoever may read the
-- decision. APPEND-ONLY: a scan may be ADDED after the decision was entered (the minutes are signed later), never removed or
-- replaced. S3ReferencedKeysGet lists the key. An erase clears AddedByUserID; AddedByName stays.
CREATE TABLE IF NOT EXISTS `DecisionFiles` (
    `FileID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `DecisionID`      int(11) UNSIGNED NOT NULL,
    `S3Key`           varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`        varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`         datetime NOT NULL,
    PRIMARY KEY (`FileID`),
    KEY `IX_DecisionFiles_Decision` (`DecisionID`, `FileID`),
    KEY `IX_DecisionFiles_AddedBy` (`AddedByUserID`),
    CONSTRAINT `FK_DecisionFiles_Decisions`
        FOREIGN KEY (`DecisionID`) REFERENCES `Decisions` (`DecisionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE DECISIONS' COUNTER (PLAN §4.15 step 2 "the next number of the year, with no gaps", §6 `DecisionCounter`; task 24): one row
-- per club and year, LastNumber only goes up. DecisionNumberNext writes it FIRST inside the entering transaction (CashNumberNext's
-- pattern): the row's lock is held until the decision is committed -- two parallel entries wait for each other and get
-- consecutive numbers; one that rolls back takes its number back.
CREATE TABLE IF NOT EXISTS `DecisionCounters` (
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `Year`        smallint(5) UNSIGNED NOT NULL,
    `LastNumber`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`ClubID`, `Year`),
    CONSTRAINT `FK_DecisionCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 18 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 18);
