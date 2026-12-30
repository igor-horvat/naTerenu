USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberFeesGet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberFeesGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- A MEMBER'S FEES AS FAR AS THE CALLER'S CLUB ROLE SEES THEM (PLAN §2.1, §4.3 steps 7 and 8,
    -- §5.12: THE API DOES NOT SEND WHAT THE SCREEN DOES NOT SHOW; task 12). The club comes from
    -- the member's row. ONE OF THREE SHAPES -- what a role may not see is NOT IN ITS ANSWER:
    --   card   the president, the treasurer: THE MEMBER CARD -- the ledger in date order with the
    --          running balance (MemberLedger), the charges, the member's rules, the club's plans
    --   owes   the secretary (and not one of the two above): ONLY "owes / doesn't"; never an amount
    --   icon   a coach, a team manager, for a member NOW in one of their groups: ONE ICON
    --          (ok | warn | bad = paid / owes / owes long); never an amount
    -- Codes: 117501 no such member of a club of yours (also a coach of other groups).
    -- Sets: my { View }, member, state, and for `card` also ledger, charges, rules, plans -- and (task 14)
    --       state.CreditCents, payments (bank and cash, with what each paid and its confirmation's
    --       number), allocations (what each payment or opening credit put on which charge) -- and (task 15)
    --       state.OwesLongDays, dunningPause (0..1, with its reason), dunningSent (the reminders, newest first).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mybalance, myoverdue BIGINT DEFAULT 0;
    DECLARE mystate VARCHAR(4) DEFAULT 'ok';
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 AND NOT EXISTS (
            SELECT 1 FROM `MemberGroups` mg
            INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = mg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL AND r.`UserID` = _UserID AND r.`ClubID` = myclub AND r.`Active` = 1) THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    SET mybalance = IFNULL((SELECT s.`BalanceCents` FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID LIMIT 1), 0);
    SET myoverdue = IFNULL((SELECT s.`OverdueCents` FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID LIMIT 1), 0);
    SET mystate = IFNULL((SELECT s.`FeeState` FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID LIMIT 1), 'ok');

    IF mypres = 1 OR mytreas = 1 THEN
        SELECT 'my' AS _set, 'card' AS `View`;
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`Category`, m.`LeftDate`,
            IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`
            FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
        SELECT 'state' AS _set, mybalance AS `BalanceCents`, myoverdue AS `OverdueCents`, mystate AS `FeeState`,
            IFNULL((SELECT s.`OwesLongDays` FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID LIMIT 1),
                   IFNULL((SELECT d.`Days` FROM `DunningSteps` d WHERE d.`ClubID` = myclub AND d.`StepKey` = 'warning'), 21)) AS `OwesLongDays`,
            IFNULL((SELECT k.`CreditCents` FROM `MemberCredits` k WHERE k.`MemberID` = _MemberID LIMIT 1), 0) AS `CreditCents`;
        SELECT 'ledger' AS _set, l.`EntryDate`, l.`EntryKind`, l.`RefID`, l.`PlanName`, l.`Period`, l.`DueDate`, l.`Status`, l.`DebitCents`, l.`CreditCents`,
            CAST(SUM(l.`DebitCents` - l.`CreditCents`) OVER (ORDER BY l.`EntryDate`, l.`EntryKind`, l.`RefID`) AS SIGNED) AS `BalanceCents`
            FROM `MemberLedger` l WHERE l.`MemberID` = _MemberID
            ORDER BY l.`EntryDate`, l.`EntryKind`, l.`RefID`;
        SELECT 'charges' AS _set, ch.`ChargeID`, ch.`Kind`, ch.`FeePlanID`, ch.`PlanNo`, ch.`PlanName`, ch.`IncomeType`, ch.`RunID`, ch.`Period`,
            ch.`BaseCents`, ch.`DiscountCents`, ch.`AmountCents`, ch.`PaidCents`, ch.`DueDate`, ch.`EntryDate`, ch.`Model`, ch.`Reference`, ch.`Status`,
            ch.`Reason`, ch.`StatusByName`, ch.`StatusAt`, ch.`IssuedByName`, ch.`IssuedAt`,
            IF(ch.`Status` IN ('open', 'partly') AND ch.`Kind` IN ('fee', 'opening') AND ch.`DueDate` < CURDATE(), 1, 0) AS `Overdue`,
            ch.`Instalments`, ch.`InstalmentNo`, ch.`InstalmentOfChargeID`
            FROM `Charges` ch WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('fee', 'opening', 'opening_credit')
            ORDER BY ch.`EntryDate` DESC, ch.`ChargeID` DESC;
        SELECT 'payments' AS _set, p.`PaymentID`, p.`Method`, p.`AmountCents`, p.`PaidOn`, p.`PayerName`, p.`Note`, p.`TakenByName`, p.`Status`,
            p.`UndoneAt`, p.`UndoneByName`, p.`UndoReason`, p.`ConfirmationNo`, p.`ConfirmationYear`, p.`ConfirmationMailedAt`, p.`TransactionID`,
            t.`StatementID`, t.`BankRef`, p.`CreatedByName`, p.`CreatedAt`, p.`GroupID`,
            CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS UNSIGNED) AS `AllocatedCents`
            FROM `Payments` p LEFT JOIN `BankTransactions` t ON t.`TransactionID` = p.`TransactionID`
            WHERE p.`MemberID` = _MemberID
            ORDER BY p.`PaidOn` DESC, p.`PaymentID` DESC;
        -- task 77: the requests to pay in instalments, the credits paid back and moved
        SELECT 'instalmentRequests' AS _set, r.`RequestID`, r.`ChargeID`, r.`Parts`, r.`Note`, r.`Status`, r.`AskedByName`, r.`DecidedByName`, r.`DecidedAt`,
            r.`DecisionNote`, r.`CreatedAt`
            FROM `InstalmentRequests` r WHERE r.`MemberID` = _MemberID ORDER BY r.`RequestID` DESC LIMIT 50;
        SELECT 'refunds' AS _set, cr.`RefundID`, cr.`ChargeID`, cr.`Method`, cr.`AmountCents`, cr.`PayeeName`, cr.`PayeeIban`, cr.`Description`, cr.`Status`,
            cr.`PaidOn`, cr.`TransactionID`, cr.`TreasuryEntryID`, cr.`CreatedByName`, cr.`CreatedAt`, cr.`CancelledByName`, cr.`CancelledAt`, cr.`CancelReason`
            FROM `CreditRefunds` cr WHERE cr.`MemberID` = _MemberID ORDER BY cr.`RefundID` DESC LIMIT 50;
        SELECT 'transfers' AS _set, t.`TransferID`, t.`FromMemberID`, fm.`Name` AS `FromName`, fm.`Surname` AS `FromSurname`, t.`ToMemberID`,
            tm.`Name` AS `ToName`, tm.`Surname` AS `ToSurname`, t.`AmountCents`, t.`AgreedByName`, t.`AgreedHow`, t.`AgreedOn`, t.`Note`, t.`ByName`, t.`CreatedAt`
            FROM `CreditTransfers` t
            INNER JOIN `ClubMembers` fm ON fm.`MemberID` = t.`FromMemberID`
            INNER JOIN `ClubMembers` tm ON tm.`MemberID` = t.`ToMemberID`
            WHERE t.`FromMemberID` = _MemberID OR t.`ToMemberID` = _MemberID ORDER BY t.`TransferID` DESC LIMIT 50;
        SELECT 'allocations' AS _set, a.`AllocationID`, a.`PaymentID`, a.`CreditChargeID`, a.`ChargeID`, a.`AmountCents`, a.`Auto`, a.`Status`, a.`CreatedAt`
            FROM `PaymentAllocations` a WHERE a.`MemberID` = _MemberID
            ORDER BY a.`AllocationID`;
        SELECT 'rules' AS _set, r.`RuleID`, r.`Kind`, r.`FeePlanID`, p.`Name` AS `PlanName`, r.`Percent`, r.`AmountCents`, r.`Reason`, r.`ReasonText`,
            r.`FromDate`, r.`ToDate`, r.`OtherPlanID`, o.`Name` AS `OtherPlanName`, r.`ByName`, r.`CreatedAt`, r.`EndedAt`
            FROM `MemberFeeRules` r
            LEFT JOIN `FeePlans` p ON p.`FeePlanID` = r.`FeePlanID`
            LEFT JOIN `FeePlans` o ON o.`FeePlanID` = r.`OtherPlanID`
            WHERE r.`MemberID` = _MemberID
            ORDER BY (r.`EndedAt` IS NULL) DESC, r.`RuleID` DESC;
        SELECT 'plans' AS _set, p.`FeePlanID`, p.`PlanNo`, p.`Name`, p.`AmountCents`, p.`Rhythm`, p.`Active`, p.`SeasonID`, s.`IsCurrent`
            FROM `FeePlans` p INNER JOIN `Seasons` s ON s.`SeasonID` = p.`SeasonID`
            WHERE p.`ClubID` = myclub ORDER BY s.`StartDate` DESC, p.`PlanNo`;
        -- task 15: the member's reminders -- the pause that holds (ITS REASON: these two roles only) and what went out
        SELECT 'dunningPause' AS _set, p.`PauseID`, p.`FromDate`, p.`Until`, p.`Reason`, p.`ByName`, p.`CreatedAt`
            FROM `DunningPauses` p WHERE p.`MemberID` = _MemberID AND p.`EndedAt` IS NULL AND p.`Until` >= CURDATE()
            ORDER BY p.`PauseID` DESC LIMIT 1;
        SELECT 'dunningSent' AS _set, s.`SentID`, s.`RunDay`, s.`StepKey`, s.`Round`, s.`ChargeID`, s.`OpenCents`, s.`State`, s.`DropReason`, s.`Push`, s.`Email`,
            IFNULL((SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = s.`PayerUserID` AND u.`DeletedAt` IS NULL), '') AS `PayerName`
            FROM `DunningSent` s WHERE s.`MemberID` = _MemberID
            ORDER BY s.`RunDay` DESC, s.`SentID` DESC LIMIT 200;
    ELSEIF mysec = 1 THEN
        SELECT 'my' AS _set, 'owes' AS `View`;
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`MemberNo`, m.`Name`, m.`Surname` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
        SELECT 'state' AS _set, IF(mystate <> 'ok', 1, 0) AS `Owes`;
    ELSE
        SELECT 'my' AS _set, 'icon' AS `View`;
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`MemberNo`, m.`Name`, m.`Surname` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
        SELECT 'state' AS _set, mystate AS `FeeState`;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
