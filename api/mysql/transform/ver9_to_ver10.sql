-- naTerenu DB v9 -> v10  REMINDERS AND DEBTORS (task 15; PLAN §4.6, §5.5, §5.11, §6, §9 question 22)
--
-- Adds: DunningSteps (the club's reminder steps: before / after / warning / monthly, each switchable,
--       its days, channels and the club's own texts; no row = the plan's default), DunningPauses (a
--       member's reminders paused until a day, with a reason only the treasurer and the president see),
--       DunningSent (one row per charge, step, round and payer: the once-per-step rule, and what the
--       worker did with it); the alert type 'fee_reminder'.
-- Views: MemberFeeState gets OwesLongDays, and "owes long" (FeeState 'bad') is now the club's warning
--       step (21 days by default) instead of a fixed 30 days.
-- Drops: Clubs.ReminderSteps (a JSON placeholder of task 02, never written: the steps are DunningSteps).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver9_to_ver10.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, guarded ALTERs, CREATE OR REPLACE VIEW).

-- Appended values only: every existing one keeps its position.
ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder') NOT NULL;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Clubs' AND COLUMN_NAME = 'ReminderSteps');
SET @sql = IF(@has = 1, 'ALTER TABLE `Clubs` DROP COLUMN `ReminderSteps`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- THE REMINDER STEPS AS A CLUB SETTING (koraci podsjetnika; PLAN §4.6 step 1, §6 `DunningStep`, §9
-- question 22; task 15): ONE ROW PER (club, step). NO ROW = THE PLAN'S DEFAULT for that step
-- (DunningStepsFill is the one place the defaults live in SQL; dunningRules.ts DUNNING_DEFAULTS is
-- its twin, dunning.spec.ts holds the two together):
--   StepKey   before    "podsjetnik" BEFORE the due date        Days -3   push + in-app
--             after     "podsjetnik" just after it              Days  7   push + e-mail with the slip
--             warning   "opomena"                               Days 21   e-mail with the slip and the card
--             monthly   "opomena" again, every Days days after the warning (Days 30)
--   Days      days from the due date (negative = before it); for `monthly` the interval.
--             The warning's Days is also "OWES LONG" for the coach's icon (the view MemberFeeState).
--   Enabled   each step can be switched off; nothing else stops the others.
--   Push      an alert in the app (Obavijesti) and a push; Email: a mail (WithSlip: the HUB-3A slips
--             of the charges attached as a PDF; WithCard: the member card in the same PDF).
--   TextHr / TextEn   THE CLUB'S TEXT in each language; NULL = OUR TEMPLATE (dunningRules.ts
--             DUNNING_TEXTS, served by the API). The receiver's language picks one. Placeholders:
--             {{club}} {{member}} {{amount}} {{due}}. Plain text (escaped in the mail).
-- Written by ClubDunningStepsSave only (the treasurer or the president; audited dunning.settings).
CREATE TABLE IF NOT EXISTS `DunningSteps` (
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `StepKey`         enum('before','after','warning','monthly') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Enabled`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Days`            smallint(6) NOT NULL,
    `Push`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Email`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithSlip`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithCard`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TextHr`          varchar(600) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `TextEn`          varchar(600) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `UpdatedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `StepKey`),
    CONSTRAINT `FK_DunningSteps_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A PAUSE OF A MEMBER'S REMINDERS (pauza podsjetnika; PLAN §4.6 step 3, §6 `DunningPause`; task 15):
-- a social case, an agreement with the board. While it holds -- FromDate <= the day <= Until, not
-- ended -- the daily step sends this member's payers nothing (DunningCandidatesFill: 'paused'), and
-- a reminder still waiting for its mail is dropped (DunningMessageClaim).
--   Until    the end date is REQUIRED (at most a year ahead); the pause ends by itself after it.
--   Reason   SEEN ONLY BY THE TREASURER AND THE PRESIDENT (ClubDebtorsList's `full` shape, the
--            card): never the secretary, a coach, a parent or an export.
--   EndedAt  ended early by hand (ClubDunningPauseEnd), or replaced by a newer pause: at most one
--            open pause per member (ClubDunningPauseSet ends the old one).
-- Written by ClubDunningPauseSet / ClubDunningPauseEnd (audited dunning.pause / dunning.pause-end).
-- The club's record: never deleted; an erased account's ids are cleared, the names stay.
CREATE TABLE IF NOT EXISTS `DunningPauses` (
    `PauseID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`         int(11) UNSIGNED NOT NULL,
    `MemberID`       int(11) UNSIGNED NOT NULL,
    `FromDate`       date NOT NULL,
    `Until`          date NOT NULL,
    `Reason`         varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `EndedAt`        datetime NULL DEFAULT NULL,
    `EndedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `EndedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`PauseID`),
    KEY `IX_DunningPauses_Member` (`MemberID`, `EndedAt`, `Until`),
    KEY `IX_DunningPauses_Club` (`ClubID`, `EndedAt`),
    CONSTRAINT `FK_DunningPauses_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_DunningPauses_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A REMINDER THAT WENT OUT (poslani podsjetnik; PLAN §4.6 step 2, §6 `DunningSent`; task 15): ONE ROW
-- PER (charge, step, round, payer). THE ONCE-PER-STEP RULE: a (charge, step, round) that has ANY row
-- is never reminded again at that step (DunningCandidatesFill: 'sent'), whatever its mail did;
-- UK_DunningSent_Once is the net under it.
--   StepKey / Round   the step of DunningSteps; Round 0, or the n-th repetition of `monthly`.
--   RunDay            the daily job's day (Zagreb's; "as of" in the code profile).
--   DaysFromDue       RunDay - the charge's due date (negative before it); OpenCents: what was open.
--   PayerUserID       who it went to: MemberPayersFill's payers -- the member of full age, the payer a
--                     guardian named, else every guardian. NEVER A CHILD, never a group chat. NULL
--                     once that account was erased (the club's record stays).
--   Push / Email / WithSlip / WithCard   what the step asked for when the row was made.
--   State   queued     made by the daily step (DunningRun); the worker (DunningMessageWorker, minute
--                      job dunning-messages) takes the rows BY (payer, member, day): ONE MESSAGE per
--                      payer and child -- one alert / push and one mail with every charge of it
--           sending    claimed (back to queued after 10 minutes)
--           sent       the mail went (and the alert, when the step pushes)
--           alerted    a push-only step: the alert and the push went
--           noEmail    a mail was wanted, the payer has no address: the alert and the push instead
--           failed     the mail failed (not sent again: the next step comes in its time)
--           dropped    re-checked before sending: paid / cancelled / written off since, the member
--                      paused, the club no longer active, the payer erased (DropReason)
--   NotificationID    the alert written for the message; MailRequestID: MailLog.RequestID.
-- Written by DunningRun (rows), DunningMessageClaim / DunningMessageDone (the worker). Never deleted.
CREATE TABLE IF NOT EXISTS `DunningSent` (
    `SentID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `MemberID`        int(11) UNSIGNED NOT NULL,
    `ChargeID`        int(11) UNSIGNED NOT NULL,
    `StepKey`         enum('before','after','warning','monthly') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Round`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `RunDay`          date NOT NULL,
    `DaysFromDue`     smallint(6) NOT NULL DEFAULT '0',
    `OpenCents`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `PayerUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `Via`             enum('own','named','guardian') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'guardian',
    `Push`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Email`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithSlip`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithCard`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `State`           enum('queued','sending','sent','alerted','noEmail','failed','dropped') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'queued',
    `DropReason`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ClaimedAt`       datetime NULL DEFAULT NULL,
    `SentAt`          datetime NULL DEFAULT NULL,
    `MailRequestID`   varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NotificationID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SentID`),
    UNIQUE KEY `UK_DunningSent_Once` (`ChargeID`, `StepKey`, `Round`, `PayerUserID`),
    KEY `IX_DunningSent_Step` (`ChargeID`, `StepKey`, `Round`),
    KEY `IX_DunningSent_State` (`State`, `SentID`),
    KEY `IX_DunningSent_Club` (`ClubID`, `RunDay`),
    KEY `IX_DunningSent_Member` (`MemberID`, `RunDay`),
    KEY `IX_DunningSent_Payer` (`PayerUserID`),
    CONSTRAINT `FK_DunningSent_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_DunningSent_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_DunningSent_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- "DOES THIS MEMBER OWE, AND FOR HOW LONG" (PLAN §4.3 step 8, §2.1, §4.6 step 4; tasks 12 and 15) -- THE
-- one place: one row per member with a card line.
--   BalanceCents   the ledger's sum (above zero = owes)
--   OverdueCents   the unpaid part of live charges whose due date has passed
--   OwesLongDays   THE CLUB'S "OPOMENA" STEP (DunningSteps 'warning'.Days; no row = 21, the plan's
--                  default -- dunningRules.ts DUNNING_DEFAULTS): task 15 made "owes long" the club's
--   FeeState       ok    nothing overdue (or the balance is not above zero)
--                  warn  owes: something is overdue
--                  bad   owes long: the oldest overdue charge was due OwesLongDays or more days ago
--                        (the day the opomena goes; feeRules.ts feeState is the twin)
-- A member with no row owes nothing ('ok'). WHO GETS WHICH COLUMN is the procs' business: the
-- president and the treasurer the amounts; the secretary only "owes / doesn't" (FeeState <> 'ok');
-- a coach and a team manager the FeeState as one icon, NEVER AN AMOUNT.
CREATE OR REPLACE VIEW `MemberFeeState` AS
    SELECT l.`ClubID`, l.`MemberID`, l.`BalanceCents`, IFNULL(o.`OverdueCents`, 0) AS `OverdueCents`, o.`OldestOverdue`,
        CAST(IFNULL(ds.`Days`, 21) AS SIGNED) AS `OwesLongDays`,
        CAST(CASE WHEN l.`BalanceCents` <= 0 OR IFNULL(o.`OverdueCents`, 0) = 0 THEN 'ok'
                  WHEN o.`OldestOverdue` <= CURDATE() - INTERVAL IFNULL(ds.`Days`, 21) DAY THEN 'bad'
                  ELSE 'warn' END AS CHAR(4)) AS `FeeState`
        FROM (SELECT g.`ClubID`, g.`MemberID`, CAST(SUM(g.`DebitCents`) - SUM(g.`CreditCents`) AS SIGNED) AS `BalanceCents`
                  FROM `MemberLedger` g GROUP BY g.`ClubID`, g.`MemberID`) l
        LEFT JOIN (SELECT c.`MemberID`, CAST(SUM(c.`AmountCents` - c.`PaidCents`) AS SIGNED) AS `OverdueCents`, MIN(c.`DueDate`) AS `OldestOverdue`
                       FROM `Charges` c
                       WHERE c.`Kind` IN ('fee', 'opening') AND c.`Status` IN ('open', 'partly') AND c.`DueDate` < CURDATE()
                       GROUP BY c.`MemberID`) o ON o.`MemberID` = l.`MemberID`
        LEFT JOIN `DunningSteps` ds ON ds.`ClubID` = l.`ClubID` AND ds.`StepKey` = 'warning';

INSERT INTO `VersionDB` (`Version`) SELECT 10 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 10);
