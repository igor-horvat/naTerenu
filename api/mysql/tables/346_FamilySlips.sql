USE `naTerenu`;

-- ONE SLIP FOR THE FAMILY (zajednička uplatnica; PLAN §4.22 steps 1-2; task 77): a payer (a parent, or an adult member) picks
-- open charges of the members they pay for IN ONE CLUB and gets ONE amount, ONE reference and ONE HUB-3A barcode. THE CHARGES KEEP
-- THEIR OWN REFERENCES (FamilySlipCharges lists them, each with the open amount it had when the slip was made).
--   No          the club's family slip number, from 10000 up (the next free under the club's row lock, never reused). A plan's
--               number stops at 9999 (task 12's P3), so a family reference is never a member's, nor the board's sample slip
--               (member number 0 with a plan's number).
--   Period      'YYYYMM': the month the slip was made (P2 of its reference).
--   Reference   model HR01, '0-<Period>-<No><K>' (FamilyReference; K = MOD11INI over all the digits, as every HR01). P1 = 0 is
--               never a member number, so the matcher knows it (statementRules.ts findFeeReference: `familyNo`).
--   AmountCents the charges' open amounts together, when it was made: what the barcode asks.
--   ByUserID    who made it: THE SLIP'S PAYER (printed on it), and the only one who sees it (another guardian of one of the
--               children sees the charges and who paid, never this slip: a half-brother's charge may be on it).
--   ReplacedByID / ReplacedAt   a newer slip of the same payer took one of its charges, or the payer made it again after one of
--               its charges was paid separately (FamilySlipRemake): "Zamijenjeno".
--   UsedAt      the first payment that came with its reference (BankLineFamilyPay). A payment with an old or replaced family
--               reference still pays its charges that are open: money is never refused.
-- Its state is worked out when it is read (FamilySlipGet): replaced | paid (every charge paid) | changed (a charge's open amount is
-- not what it was: paid separately, partly, cancelled -- the slip says so and offers to make it again) | open.
-- Written by FamilySlipMake, FamilySlipRemake and BankLineFamilyPay. Never deleted (an erased payer's id is cleared, the
-- name becomes "Bivši korisnik").
CREATE TABLE IF NOT EXISTS `FamilySlips` (
    `FamilySlipID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `No`               int(11) UNSIGNED NOT NULL,
    `Period`           char(6) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Model`            char(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HR01',
    `Reference`        varchar(22) COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReplacedByID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `ReplacedAt`       datetime NULL DEFAULT NULL,
    `UsedAt`           datetime NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`FamilySlipID`),
    UNIQUE KEY `UK_FamilySlips_No` (`ClubID`, `No`),
    KEY `IX_FamilySlips_Reference` (`ClubID`, `Reference`),
    KEY `IX_FamilySlips_By` (`ByUserID`, `ReplacedByID`),
    CONSTRAINT `FK_FamilySlips_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
