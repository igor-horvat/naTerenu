-- naTerenu DB v7 -> v8  HUB-3A SLIPS: THE BARCODE, THE PDF, THE MAIL, "PLATI" AND THE SLIP BY LINK (task 13; PLAN §4.4, §5.5, §6)
--
-- Adds: Slips (one HUB-3A slip per charge and payer as it was sent: who, the mail's state, the
--       link's token hash, replaced by a newer slip) and the VIEW SlipCharges (what a slip prints
--       except the payer, and the slip's state: open / replaced / cancelled / paid / written_off /
--       unavailable / noAccount / none).
-- Enum: Notifications.Type + slip_new.
-- S3:   nothing (a slip's PDF is drawn when it is asked for, never stored).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver7_to_ver8.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE VIEW, MODIFY COLUMN
-- that appends to the enum).

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new') NOT NULL;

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

-- WHAT A SLIP PRINTS, EXCEPT THE PAYER (PLAN §4.4 step 2; task 13) -- A VIEW, the one place: the
-- worker's mails, "Plati" in the app, the slip by link, the batch PDF and the sample all read it.
--   OpenCents      what is left to pay (a partly paid charge: the rest) -- the slip's amount
--   RecipientName  the account holder's name EXACTLY as the bank has it (Verification of Payee
--                  checks it; '' = the club's legal name); the HUB3 payload cuts it to 25
--   Iban           the club's DEFAULT active account; NULL = no slip can be made (117624)
--   SlipState      open        a slip can be paid
--                  replaced    the charge was cancelled and issued again (a newer live charge of
--                              the same member, plan and period -- for a season plan or an opening
--                              in any period): "Zamijenjeno"
--                  cancelled | paid | written_off   the charge's own state: nothing to pay
--                  unavailable the club is neither active nor paused (setup sends nothing; a
--                              closed club takes no payments through us)
--                  noAccount   the club has no default account now
--                  none        not a charge a slip is for (an opening credit, no reference)
--                  A slip row's own ReplacedAt overrides it with 'replaced' (SlipPublicGet).
--                  slips/slipRules.ts slipState() is its twin (slips.spec.ts compares).
CREATE OR REPLACE VIEW `SlipCharges` AS
    SELECT ch.`ChargeID`, ch.`ClubID`, ch.`MemberID`, ch.`Kind`, ch.`FeePlanID`, ch.`PlanNo`, ch.`PlanName`, ch.`Period`,
        ch.`AmountCents`, ch.`PaidCents`,
        CAST(IF(ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0) AS UNSIGNED) AS `OpenCents`,
        ch.`DueDate`, ch.`Model`, ch.`Reference`, CAST(ch.`Status` AS CHAR(12)) AS `Status`, ch.`IssuedAt`, ch.`RunID`,
        m.`MemberNo`, m.`PersonID`, m.`Name` AS `MemberName`, m.`Surname` AS `MemberSurname`, m.`Address` AS `MemberAddress`,
        m.`PostalCode` AS `MemberPostalCode`, m.`City` AS `MemberCity`, m.`LeftDate`,
        c.`ShortName` AS `ClubName`, CAST(c.`Status` AS CHAR(10)) AS `ClubStatus`,
        IF(IFNULL(b.`HolderName`, '') <> '', b.`HolderName`, c.`LegalName`) AS `RecipientName`,
        c.`Address` AS `RecipientStreet`, TRIM(CONCAT(c.`PostalCode`, ' ', c.`City`)) AS `RecipientCity`,
        b.`Iban`,
        CAST(CASE
            WHEN ch.`Kind` = 'opening_credit' OR ch.`Reference` = '' THEN 'none'
            WHEN ch.`Status` = 'cancelled' AND EXISTS (SELECT 1 FROM `Charges` n LEFT JOIN `FeePlans` p ON p.`FeePlanID` = n.`FeePlanID`
                     WHERE n.`MemberID` = ch.`MemberID` AND n.`Kind` = ch.`Kind` AND n.`PlanNo` = ch.`PlanNo` AND n.`Live` = 1
                       AND n.`ChargeID` > ch.`ChargeID` AND (n.`Period` = ch.`Period` OR p.`Rhythm` = 'season' OR ch.`Kind` = 'opening')) THEN 'replaced'
            WHEN ch.`Status` = 'cancelled' THEN 'cancelled'
            WHEN ch.`Status` = 'written_off' THEN 'written_off'
            WHEN ch.`Status` = 'paid' OR ch.`PaidCents` >= ch.`AmountCents` THEN 'paid'
            WHEN c.`Status` NOT IN ('active', 'paused') THEN 'unavailable'
            WHEN b.`Iban` IS NULL THEN 'noAccount'
            ELSE 'open' END AS CHAR(12)) AS `SlipState`
        FROM `Charges` ch
        INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = ch.`ClubID`
        LEFT JOIN `ClubBankAccounts` b ON b.`ClubID` = ch.`ClubID` AND b.`IsDefault` = 1 AND b.`Active` = 1;

INSERT INTO `VersionDB` (`Version`) SELECT 8 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 8);
