USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PaymentGroupSets`;
DELIMITER $$
CREATE PROCEDURE `PaymentGroupSets`(
    IN _GroupID INT UNSIGNED
)
MyProc:BEGIN
    -- A GROUP'S PAYMENT AS ONE CONFIRMATION (task 77; internal: ClubPaymentGroupGet / PaymentGroupMineGet check the caller): the
    -- sets in the shape of ClubPaymentGet, so the one confirmation PDF (paymentConfirmation.ts) draws it -- payment = the group
    -- (its number, day, payer, who took it, status), member = the members' names together, club, allocations of every member's
    -- payment (the plan's name led by the child: "Luka H.: Članarina"); and payments, one row per member.
    SELECT 'payment' AS _set, (SELECT MIN(p.`PaymentID`) FROM `Payments` p WHERE p.`GroupID` = g.`GroupID`) AS `PaymentID`, g.`GroupID`, g.`ClubID`,
        NULL AS `MemberID`, g.`Method`, g.`AmountCents`, g.`PaidOn`, g.`PayerName`, g.`TakenByName`, g.`Status`, g.`UndoneAt`, g.`ConfirmationNo`,
        g.`ConfirmationYear`, g.`TransactionID`, g.`CreatedAt`, g.`Note`, g.`UndoReason`, g.`UndoneByName`, g.`ConfirmationMailedAt`, g.`ConfirmationMails`,
        g.`CreatedByName`, g.`CreditMemberID`, g.`FamilySlipID`
        FROM `PaymentGroups` g WHERE g.`GroupID` = _GroupID;
    SELECT 'member' AS _set, NULL AS `MemberID`, NULL AS `MemberNo`,
        LEFT(GROUP_CONCAT(DISTINCT CONCAT(m.`Name`, ' ', m.`Surname`) ORDER BY m.`Name`, m.`Surname` SEPARATOR ', '), 300) AS `Name`, '' AS `Surname`
        FROM `Payments` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID` WHERE p.`GroupID` = _GroupID;
    SELECT 'club' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`
        FROM `PaymentGroups` g INNER JOIN `Clubs` c ON c.`ClubID` = g.`ClubID` WHERE g.`GroupID` = _GroupID;
    SELECT 'allocations' AS _set, a.`ChargeID`, a.`AmountCents`, a.`Auto`, a.`Status`, ch.`Kind`, ch.`MemberID`,
        LEFT(CONCAT(m.`Name`, ' ', LEFT(m.`Surname`, 1), '.: ', IF(ch.`Kind` = 'opening', 'Početno stanje', ch.`PlanName`)), 120) AS `PlanName`,
        ch.`Period`, ch.`Model`, ch.`Reference`
        FROM `Payments` p
        INNER JOIN `PaymentAllocations` a ON a.`PaymentID` = p.`PaymentID`
        INNER JOIN `Charges` ch ON ch.`ChargeID` = a.`ChargeID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        WHERE p.`GroupID` = _GroupID ORDER BY ch.`DueDate`, a.`AllocationID`;
    SELECT 'payments' AS _set, p.`PaymentID`, p.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, p.`AmountCents`, p.`Status`,
        CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS UNSIGNED) AS `AllocatedCents`
        FROM `Payments` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
        WHERE p.`GroupID` = _GroupID ORDER BY m.`Name`, m.`Surname`;
END $$

DELIMITER ;
