USE `naTerenu`;

-- WHAT A SLIP PRINTS, EXCEPT THE PAYER (PLAN §4.4 step 2; task 13) -- A VIEW, the one place: the
-- worker's mails, "Plati" in the app, the slip by link, the batch PDF and the sample all read it.
--   OpenCents      what is left to pay (a partly paid charge: the rest) -- the slip's amount
--   RecipientName  the account holder's name EXACTLY as the bank has it (Verification of Payee
--                  checks it; '' = the club's legal name); the HUB3 payload cuts it to 25
--   Iban           the club's DEFAULT active account; NULL = no slip can be made (117624)
--   SlipState      open        a slip can be paid
--                  replaced    the charge was cancelled and issued again (a newer live charge of
--                              the same member, plan and period -- for a season plan or an opening
--                              in any period): "Zamijenjeno"; or it was SPLIT into instalments
--                              (task 77: Instalments > 0, InstalmentNo 0) -- each part has its own slip
--                  cancelled | paid | written_off   the charge's own state: nothing to pay
--                  unavailable the club is neither active nor paused (setup sends nothing; a
--                              closed club takes no payments through us)
--                  noAccount   the club has no default account now
--                  none        not a charge a slip is for (an opening credit, a refund, a transfer: no reference)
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
            WHEN ch.`Kind` NOT IN ('fee', 'opening') OR ch.`Reference` = '' THEN 'none'
            WHEN ch.`Status` = 'cancelled' AND ch.`Instalments` > 0 AND ch.`InstalmentNo` = 0 THEN 'replaced'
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
