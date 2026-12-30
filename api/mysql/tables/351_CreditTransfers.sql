USE `naTerenu`;

-- A CREDIT MOVED TO A BROTHER OR SISTER (prijenos preplate; PLAN §4.22 step 4; task 77): "a credit moves to a brother or sister ONLY
-- WHEN THE PAYER AGREES, AND THIS IS LOGGED". The treasurer or the president moves part or all of one member's credit to another
-- member of the same club WHO SHARES A PAYER WITH THEM (FamilyPayersFill: an adult who pays for both -- a guardian of both, or the
-- payer named on both), naming WHICH OF THOSE PAYERS AGREED, how and on which day. This row is that log; the audit
-- (fees.credit-transfer) is its second copy. Nothing is moved without it.
--   OutChargeID   the giver's line (Charges Kind 'transfer_out', paid by the giver's credit at once)
--   InChargeID    the receiver's (Charges Kind 'transfer_in': a source of credit, as an opening credit; it pays the receiver's
--                 open charges at once, MemberCreditApply)
--   AgreedByUserID / AgreedByName   the payer who agreed (one of the two members' common payers when it was made)
--   AgreedHow     in_person | phone | email | message (a message in the app's chat or by text)
-- Written by ClubCreditTransfer only; never changed or deleted (an erased payer's id is cleared, the name stays: it is the record
-- of the agreement the club relied on).
CREATE TABLE IF NOT EXISTS `CreditTransfers` (
    `TransferID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `FromMemberID`     int(11) UNSIGNED NOT NULL,
    `ToMemberID`       int(11) UNSIGNED NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `OutChargeID`      int(11) UNSIGNED NOT NULL,
    `InChargeID`       int(11) UNSIGNED NOT NULL,
    `AgreedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AgreedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AgreedHow`        enum('in_person','phone','email','message') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AgreedOn`         date NOT NULL,
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`TransferID`),
    KEY `IX_CreditTransfers_Club` (`ClubID`, `CreatedAt`),
    KEY `IX_CreditTransfers_From` (`FromMemberID`),
    KEY `IX_CreditTransfers_To` (`ToMemberID`),
    KEY `IX_CreditTransfers_Agreed` (`AgreedByUserID`),
    CONSTRAINT `FK_CreditTransfers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
