USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatementGet`;
DELIMITER $$
CREATE PROCEDURE `ClubStatementGet`(
    IN _UserID      INT UNSIGNED,
    IN _StatementID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE STATEMENT'S LINES (PLAN §4.5 step 2; task 14): THE TREASURER OR THE PRESIDENT. Every line this
    -- file brought (a line an earlier file of the account already had is that file's), with its status:
    -- a matched line its payment and what it paid, a suggested line the member and what accepting would
    -- pay NOW (the stored suggestion; accepting works it out again), an unmatched line its candidates.
    -- Codes: 117631 no such statement of a club of yours | 117002.
    -- Sets: statement (with FileS3Key: the API reads the kept file with it and never sends it on), lines (at most 5000), allocations { TransactionID, Source: suggested | paid, ChargeID,
    --       AmountCents, Kind, PlanName, Period, Reference, ChargeStatus }, candidates { TransactionID,
    --       MemberID, MemberNo, Name, Surname }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SET myclub = IFNULL((SELECT s.`ClubID` FROM `BankStatements` s WHERE s.`StatementID` = _StatementID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 117631 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117631 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'statement' AS _set, s.`StatementID`, s.`ClubID`, mystatus AS `ClubStatus`, s.`BankAccountID`, s.`Iban`, b.`BankName`, s.`Format`, s.`FileName`,
        s.`StatementNo`, s.`SeqNo`, s.`FromDate`, s.`ToDate`, s.`OpeningCents`, s.`ClosingCents`, s.`CreditCents`, s.`DebitCents`, s.`LinesInFile`, s.`LinesNew`,
        s.`LinesKnown`, s.`LinesSkipped`, s.`ImportedByName`, s.`ImportedAt`, IF(s.`FileS3Key` <> '', 1, 0) AS `FileKept`, s.`FileS3Key`,
        CASE WHEN s.`OpeningCents` IS NULL OR s.`ClosingCents` IS NULL THEN NULL
             WHEN s.`OpeningCents` + CAST(s.`CreditCents` AS SIGNED) - CAST(s.`DebitCents` AS SIGNED) = s.`ClosingCents` THEN 1 ELSE 0 END AS `BalanceOk`
        FROM `BankStatements` s INNER JOIN `ClubBankAccounts` b ON b.`BankAccountID` = s.`BankAccountID`
        WHERE s.`StatementID` = _StatementID;
    SELECT 'lines' AS _set, t.`TransactionID`, t.`BookingDate`, t.`ValueDate`, t.`Direction`, t.`AmountCents`, t.`PartyName`, t.`PartyIban`, t.`Model`,
        t.`Reference`, t.`Description`, t.`BankRef`, t.`RefFound`, t.`RefSource`, t.`RefValid`, t.`Status`, t.`MatchKind`, t.`AutoOff`,
        t.`SuggestMemberID`, sm.`MemberNo` AS `SuggestMemberNo`, sm.`Name` AS `SuggestName`, sm.`Surname` AS `SuggestSurname`, t.`SuggestChargeID`,
        JSON_UNQUOTE(JSON_EXTRACT(t.`Suggestion`, '$.Why')) AS `Why`, CAST(JSON_EXTRACT(t.`Suggestion`, '$.CreditCents') AS SIGNED) AS `SuggestCreditCents`,
        t.`PaymentID`, p.`MemberID` AS `PaidMemberID`, pm.`MemberNo` AS `PaidMemberNo`, pm.`Name` AS `PaidName`, pm.`Surname` AS `PaidSurname`,
        t.`NotFeeType`, t.`Note`, t.`DecidedByName`, t.`DecidedAt`, t.`TreasuryEntryID`,
        t.`PaymentGroupID`, CAST(JSON_EXTRACT(t.`Suggestion`, '$.Family') AS UNSIGNED) AS `FamilySlipID`,
        CAST(JSON_EXTRACT(t.`Suggestion`, '$.CreditMemberID') AS UNSIGNED) AS `SuggestCreditMemberID`,
        (SELECT cr.`RefundID` FROM `CreditRefunds` cr WHERE cr.`TransactionID` = t.`TransactionID` AND cr.`Status` = 'paid' LIMIT 1) AS `RefundID`
        FROM `BankTransactions` t
        LEFT JOIN `ClubMembers` sm ON sm.`MemberID` = t.`SuggestMemberID`
        LEFT JOIN `Payments` p ON p.`PaymentID` = t.`PaymentID`
        LEFT JOIN `ClubMembers` pm ON pm.`MemberID` = p.`MemberID`
        WHERE t.`StatementID` = _StatementID
        ORDER BY t.`BookingDate`, t.`TransactionID`
        LIMIT 5000;
    -- task 77: every allocation names its member (a family line pays several); a matched line's are all its payments'
    SELECT 'allocations' AS _set, t.`TransactionID`, 'suggested' AS `Source`, j.`ChargeID`, j.`AmountCents`, ch.`Kind`, ch.`PlanName`, ch.`Period`, ch.`Reference`,
        ch.`Status` AS `ChargeStatus`, ch.`MemberID`, am.`Name` AS `MemberName`, am.`Surname` AS `MemberSurname`
        FROM `BankTransactions` t
        INNER JOIN JSON_TABLE(t.`Suggestion`, '$.Allocations[*]' COLUMNS (`ChargeID` INT UNSIGNED PATH '$.ChargeID', `AmountCents` INT UNSIGNED PATH '$.AmountCents')) j
        INNER JOIN `Charges` ch ON ch.`ChargeID` = j.`ChargeID`
        INNER JOIN `ClubMembers` am ON am.`MemberID` = ch.`MemberID`
        WHERE t.`StatementID` = _StatementID AND t.`Status` = 'suggested'
    UNION ALL
    SELECT 'allocations', t.`TransactionID`, 'paid', a.`ChargeID`, a.`AmountCents`, ch.`Kind`, ch.`PlanName`, ch.`Period`, ch.`Reference`, ch.`Status`,
        ch.`MemberID`, am.`Name`, am.`Surname`
        FROM `BankTransactions` t
        INNER JOIN `Payments` lp ON lp.`TransactionID` = t.`TransactionID` AND lp.`Status` = 'active'
        INNER JOIN `PaymentAllocations` a ON a.`PaymentID` = lp.`PaymentID` AND a.`Status` = 'active'
        INNER JOIN `Charges` ch ON ch.`ChargeID` = a.`ChargeID`
        INNER JOIN `ClubMembers` am ON am.`MemberID` = ch.`MemberID`
        WHERE t.`StatementID` = _StatementID AND t.`Status` = 'matched'
    ORDER BY 2, 4;
    -- task 77: the members of a suggested family line's slip (whose credit the rest may be)
    SELECT 'familyMembers' AS _set, t.`TransactionID`, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`
        FROM `BankTransactions` t
        INNER JOIN `FamilySlipCharges` fc ON fc.`FamilySlipID` = CAST(JSON_EXTRACT(t.`Suggestion`, '$.Family') AS UNSIGNED)
        INNER JOIN `ClubMembers` m ON m.`MemberID` = fc.`MemberID`
        WHERE t.`StatementID` = _StatementID AND t.`Status` = 'suggested' AND t.`MatchKind` = 'family'
        GROUP BY t.`TransactionID`, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`
        ORDER BY t.`TransactionID`, m.`Name`;
    SELECT 'candidates' AS _set, t.`TransactionID`, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`
        FROM `BankTransactions` t
        INNER JOIN JSON_TABLE(t.`Suggestion`, '$.Candidates[*]' COLUMNS (`MemberID` INT UNSIGNED PATH '$')) j
        INNER JOIN `ClubMembers` m ON m.`MemberID` = j.`MemberID`
        WHERE t.`StatementID` = _StatementID AND t.`Status` = 'unmatched';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
