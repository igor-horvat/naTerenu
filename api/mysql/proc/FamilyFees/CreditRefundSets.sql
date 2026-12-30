USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CreditRefundSets`;
DELIMITER $$
CREATE PROCEDURE `CreditRefundSets`(
    IN _RefundID INT UNSIGNED
)
MyProc:BEGIN
    -- A CREDIT PAID BACK, AS THE TREASURER COPIES IT INTO THE CLUB'S INTERNET BANKING (task 77; internal): the refund, the member,
    -- the payee and THE CLUB AS THE PAYER (its default account: the IBAN the money leaves from), the cash document of a cash one.
    -- familyFeesRules.ts refundOrderFields() makes the HUB-3A fields (payer = the club, recipient = the payee, model HR99).
    SELECT 'refund' AS _set, r.`RefundID`, r.`ClubID`, r.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`LeftDate`, r.`ChargeID`, r.`Method`,
        r.`AmountCents`, r.`PayeeName`, r.`PayeeIban`, r.`Description`, r.`Note`, r.`Status`, r.`PaidOn`, r.`TransactionID`, r.`TreasuryEntryID`,
        e.`CashDocKind`, e.`CashDocNo`, e.`CashDocYear`, r.`CreatedByName`, r.`CreatedAt`, r.`CancelledByName`, r.`CancelledAt`, r.`CancelReason`,
        c.`ShortName` AS `ClubName`, IF(IFNULL(b.`HolderName`, '') <> '', b.`HolderName`, c.`LegalName`) AS `ClubHolder`, c.`Address` AS `ClubStreet`,
        TRIM(CONCAT(c.`PostalCode`, ' ', c.`City`)) AS `ClubCity`, b.`Iban` AS `ClubIban`,
        CAST(IFNULL((SELECT cr.`CreditCents` FROM `MemberCredits` cr WHERE cr.`MemberID` = r.`MemberID`), 0) AS SIGNED) AS `CreditLeftCents`
        FROM `CreditRefunds` r
        INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
        LEFT JOIN `ClubBankAccounts` b ON b.`ClubID` = r.`ClubID` AND b.`IsDefault` = 1 AND b.`Active` = 1
        LEFT JOIN `TreasuryEntries` e ON e.`EntryID` = r.`TreasuryEntryID`
        WHERE r.`RefundID` = _RefundID;
END $$

DELIMITER ;
