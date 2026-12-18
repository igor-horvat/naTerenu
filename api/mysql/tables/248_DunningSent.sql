USE `naTerenu`;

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
