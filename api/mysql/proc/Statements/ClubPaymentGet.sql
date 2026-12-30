USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPaymentGet`;
DELIMITER $$
CREATE PROCEDURE `ClubPaymentGet`(
    IN _UserID    INT UNSIGNED,
    IN _PaymentID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE PAYMENT, AS THE CONFIRMATION OF PAYMENT PRINTS IT (potvrda o uplati; PLAN §4.5 step 5; task 14):
    -- THE TREASURER OR THE PRESIDENT. The payment (a cash one with its number), the member, the club's
    -- legal data, and what it paid. The PDF is drawn from this, never stored.
    -- Codes: 117642 no such payment of a club of yours | 117002.
    -- Sets: payment, member, club, allocations.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SET myclub = IFNULL((SELECT p.`ClubID` FROM `Payments` p WHERE p.`PaymentID` = _PaymentID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'payment' AS _set, p.`PaymentID`, p.`ClubID`, p.`MemberID`, p.`GroupID`, p.`Method`, p.`AmountCents`, p.`PaidOn`, p.`PayerName`, p.`TakenByName`, p.`Status`,
        p.`UndoneAt`, p.`ConfirmationNo`, p.`ConfirmationYear`, p.`TransactionID`, p.`CreatedAt`, p.`Note`, p.`UndoReason`, p.`UndoneByName`, p.`ConfirmationMailedAt`, p.`ConfirmationMails`, p.`CreatedByName`,
        CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS UNSIGNED) AS `AllocatedCents`
        FROM `Payments` p WHERE p.`PaymentID` = _PaymentID;
    SELECT 'member' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname` FROM `Payments` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
        WHERE p.`PaymentID` = _PaymentID;
    SELECT 'club' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`
        FROM `Payments` p INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID` WHERE p.`PaymentID` = _PaymentID;
    SELECT 'allocations' AS _set, a.`ChargeID`, a.`AmountCents`, a.`Auto`, a.`Status`, ch.`Kind`, ch.`PlanName`, ch.`Period`, ch.`Model`, ch.`Reference`
        FROM `PaymentAllocations` a INNER JOIN `Charges` ch ON ch.`ChargeID` = a.`ChargeID`
        WHERE a.`PaymentID` = _PaymentID ORDER BY ch.`DueDate`, a.`AllocationID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
