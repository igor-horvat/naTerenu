USE `naTerenu`;

-- A SLIP (uplatnica; PLAN §4.4 steps 3-7, §6 `Slip`; task 13): ONE HUB-3A PAYMENT ORDER FOR ONE
-- CHARGE AND ONE PAYER, as it was SENT. The slip's printed values are NOT stored: they are drawn
-- from the charge, the club and its default account when the slip is shown (the view
-- SlipCharges), so a partly paid charge shows what is left and a corrected address prints. What
-- is stored is who it went to and how far its mail got.
--   PayerUserID   the payer (MemberPayersGet: the member of full age with an own account, the
--                 payer a guardian named -- may be a helper --, else every guardian). NULL once
--                 that account was erased. NEVER a minor's own address (PLAN §4.0).
--   MailState     queued     made when the charge was issued in an ACTIVE club with a default
--                            account; the worker (SlipMailWorker, minute job slip-mails) takes it
--                 sending    claimed by the worker (back to queued after 10 minutes)
--                 sent       the mail went (one mail per payer and child, the PDF attached and
--                            the link <web>/u/<token>), with the alert and the push
--                 noEmail    the payer has no address: the alert and the push only
--                 failed     the mail failed ("Pošaljite neposlane" queues it again)
--                 dropped    the charge was paid or cancelled before the mail went
--   TokenHash     SHA-256 of the link's token. The token is made by the worker and lives ONLY in
--                 the mail: a dump of this table holds no working link. The link shows the slip
--                 while the charge is open; paid, cancelled, written off or REPLACED, it says so
--                 (SlipPublicGet; the state is the view's SlipState).
--   ReplacedAt    the charge was cancelled and issued again, or its amount was changed: a new
--                 slip was made and this one's link says "Zamijenjeno". Live is NULL then, so
--                 UK_Slips_Live keeps ONE live slip per (charge, payer).
-- Written by SlipsMakeForCharge (the one place a slip is made: issuing a run, a charge by hand, an
-- opening debt, "Pošaljite neposlane"), SlipMailClaim / SlipMailDone (the worker), SlipPublicGet
-- (LinkOpenedAt) and ClubChargeEdit (a changed amount replaces the slips). Never deleted with an
-- account (AdminUserErase clears the payer and the token): it is the club's record of what it sent.
CREATE TABLE IF NOT EXISTS `Slips` (
    `SlipID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `PayerUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `Via`              enum('own','named','guardian') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'guardian',
    `MailState`        enum('queued','sending','sent','noEmail','failed','dropped') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'queued',
    `ClaimedAt`        datetime NULL DEFAULT NULL,
    `TokenHash`        char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `MailedAt`         datetime NULL DEFAULT NULL,
    -- The worker's request id of the mail: MailLog.RequestID (the console's mail log) -- "mail id".
    `MailRequestID`    varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LinkOpenedAt`     datetime NULL DEFAULT NULL,
    `ReplacedAt`       datetime NULL DEFAULT NULL,
    `ReplacedBySlipID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Live`             tinyint(1) GENERATED ALWAYS AS (IF(`ReplacedAt` IS NULL, 1, NULL)) STORED,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SlipID`),
    UNIQUE KEY `UK_Slips_Token` (`TokenHash`),
    UNIQUE KEY `UK_Slips_Live` (`ChargeID`, `PayerUserID`, `Live`),
    KEY `IX_Slips_Mail` (`MailState`, `SlipID`),
    KEY `IX_Slips_Payer` (`PayerUserID`, `MemberID`),
    KEY `IX_Slips_Club` (`ClubID`, `MailState`),
    CONSTRAINT `FK_Slips_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Slips_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Slips_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
