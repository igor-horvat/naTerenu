USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberPaymentGet`;
DELIMITER $$
CREATE PROCEDURE `MemberPaymentGet`(
    IN _UserID    INT UNSIGNED,
    IN _PaymentID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE PAYMENT FOR WHO ACTS FOR THE MEMBER (the confirmation of a cash payment in the app; task 14):
    -- MEMBERFEESACCESSCHECK on the payment's member (own, a guardian, a helper only as the named payer);
    -- a club that is not yet active shows nothing. NOT sent: the club's note, why it was undone, who
    -- recorded it -- the club's own notes (who RECEIVED the cash is on the confirmation itself).
    -- Codes: 117642 no such payment | 117302 a helper who is not the payer.
    -- Sets: payment, member, club, allocations.
    DECLARE mycan TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE myclubstatus VARCHAR(10) DEFAULT '';
    SET mymember = IFNULL((SELECT p.`MemberID` FROM `Payments` p WHERE p.`PaymentID` = _PaymentID LIMIT 1), 0);
    IF mymember = 0 THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberFeesAccessCheck`(_UserID, mymember, mycan, mylevel);
    IF mylevel = '' THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycan = 0 THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    SET myclubstatus = IFNULL((SELECT c.`Status` FROM `Payments` p INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID` WHERE p.`PaymentID` = _PaymentID LIMIT 1), '');
    IF myclubstatus NOT IN ('active', 'paused') THEN
        SELECT 117642 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'payment' AS _set, p.`PaymentID`, p.`ClubID`, p.`MemberID`, p.`GroupID`, p.`Method`, p.`AmountCents`, p.`PaidOn`, p.`PayerName`, p.`TakenByName`, p.`Status`,
        p.`UndoneAt`, p.`ConfirmationNo`, p.`ConfirmationYear`, p.`TransactionID`, p.`CreatedAt`,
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
