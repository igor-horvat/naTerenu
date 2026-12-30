USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberFeesMineGet`;
DELIMITER $$
CREATE PROCEDURE `MemberFeesMineGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE MEMBER'S CARD FOR WHO ACTS FOR THEM (PLAN §4.3 step 7: "in the app for the guardians";
    -- task 12): MEMBERFEESACCESSCHECK decides -- the member themself, a guardian (level full), or
    -- a helper ONLY as the named payer. Anybody else: 117501 (not found), a helper who is not the
    -- payer: 117302. The charges with their model and reference (what a parent types into the
    -- bank's app until task 13 brings the slip), and the same ledger the treasurer sees, with the
    -- running balance. NOT sent: why a charge was cancelled or written off, who at the club did
    -- what -- the club's own notes. A club that is not yet active shows nothing.
    -- Codes: 117501 | 117302.
    -- Sets: member, state { BalanceCents, OverdueCents, FeeState, CreditCents }, charges, ledger, payee { Name, Iban },
    --       payments (task 14: bank and cash, a cash one with its confirmation's number; never the club's
    --       notes, nor why one was undone).
    DECLARE mycan TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclubstatus VARCHAR(10) DEFAULT '';
    CALL `MemberFeesAccessCheck`(_UserID, _MemberID, mycan, mylevel);
    IF mylevel = '' THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycan = 0 THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    SET myclubstatus = IFNULL((SELECT c.`Status` FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID LIMIT 1), '');
    IF myclubstatus NOT IN ('active', 'paused') THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, m.`MemberNo`, m.`Name`, m.`Surname`, mylevel AS `Level`,
        IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`
        FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID;
    SELECT 'state' AS _set,
        IFNULL((SELECT s.`BalanceCents` FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID LIMIT 1), 0) AS `BalanceCents`,
        IFNULL((SELECT s.`OverdueCents` FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID LIMIT 1), 0) AS `OverdueCents`,
        IFNULL((SELECT s.`FeeState` FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID LIMIT 1), 'ok') AS `FeeState`,
        IFNULL((SELECT k.`CreditCents` FROM `MemberCredits` k WHERE k.`MemberID` = _MemberID LIMIT 1), 0) AS `CreditCents`;
    SELECT 'charges' AS _set, ch.`ChargeID`, ch.`Kind`, ch.`PlanName`, ch.`Period`, ch.`BaseCents`, ch.`DiscountCents`, ch.`AmountCents`, ch.`PaidCents`,
        ch.`DueDate`, ch.`EntryDate`, ch.`Model`, ch.`Reference`, ch.`Status`,
        IF(ch.`Status` IN ('open', 'partly') AND ch.`Kind` IN ('fee', 'opening') AND ch.`DueDate` < CURDATE(), 1, 0) AS `Overdue`,
        ch.`Instalments`, ch.`InstalmentNo`, ch.`InstalmentOfChargeID`,
        -- task 77: whether the payer may ask to pay it in instalments (InstalmentRequestAdd's 118167; the plan's id is not sent)
        IF(((ch.`Kind` = 'fee' AND IFNULL(ch.`FeePlanID`, 0) > 0) OR ch.`Kind` = 'opening') AND ch.`Status` IN ('open', 'partly')
           AND ch.`Instalments` = 0 AND ch.`InstalmentNo` = 0, 1, 0) AS `MayAskInstalments`
        FROM `Charges` ch WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('fee', 'opening', 'opening_credit')
        ORDER BY (ch.`Status` IN ('open', 'partly')) DESC, ch.`DueDate` DESC, ch.`ChargeID` DESC;
    SELECT 'ledger' AS _set, l.`EntryDate`, l.`EntryKind`, l.`RefID`, l.`PlanName`, l.`Period`, l.`DueDate`, l.`Status`, l.`DebitCents`, l.`CreditCents`,
        CAST(SUM(l.`DebitCents` - l.`CreditCents`) OVER (ORDER BY l.`EntryDate`, l.`EntryKind`, l.`RefID`) AS SIGNED) AS `BalanceCents`
        FROM `MemberLedger` l WHERE l.`MemberID` = _MemberID
        ORDER BY l.`EntryDate`, l.`EntryKind`, l.`RefID`;
    SELECT 'payments' AS _set, p.`PaymentID`, p.`Method`, p.`AmountCents`, p.`PaidOn`, p.`Status`,
        IFNULL(p.`ConfirmationNo`, g.`ConfirmationNo`) AS `ConfirmationNo`, IFNULL(p.`ConfirmationYear`, g.`ConfirmationYear`) AS `ConfirmationYear`, p.`GroupID`,
        CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS UNSIGNED) AS `AllocatedCents`
        FROM `Payments` p LEFT JOIN `PaymentGroups` g ON g.`GroupID` = p.`GroupID` WHERE p.`MemberID` = _MemberID
        ORDER BY p.`PaidOn` DESC, p.`PaymentID` DESC;
    -- task 77: the caller's OWN requests to pay in instalments (another guardian's words are not shown), and the credit paid back
    SELECT 'instalmentRequests' AS _set, r.`RequestID`, r.`ChargeID`, r.`Parts`, r.`Note`, r.`Status`, r.`DecisionNote`, r.`DecidedAt`, r.`CreatedAt`
        FROM `InstalmentRequests` r WHERE r.`MemberID` = _MemberID AND r.`AskedByUserID` = _UserID
        ORDER BY r.`RequestID` DESC LIMIT 20;
    SELECT 'refunds' AS _set, cr.`RefundID`, cr.`Method`, cr.`AmountCents`, cr.`Status`, cr.`PaidOn`, cr.`CreatedAt`
        FROM `CreditRefunds` cr WHERE cr.`MemberID` = _MemberID AND cr.`Status` <> 'cancelled'
        ORDER BY cr.`RefundID` DESC LIMIT 20;
    -- WHERE TO PAY, until task 13 brings the slip: the club's default account, with the holder's
    -- name exactly as the bank has it (Verification of Payee checks it). No row = no account yet.
    SELECT 'payee' AS _set, IF(b.`HolderName` <> '', b.`HolderName`, c.`LegalName`) AS `Name`, b.`Iban`
        FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
        INNER JOIN `ClubBankAccounts` b ON b.`ClubID` = c.`ClubID` AND b.`Active` = 1
        WHERE m.`MemberID` = _MemberID
        ORDER BY b.`IsDefault` DESC, b.`BankAccountID`
        LIMIT 1;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
