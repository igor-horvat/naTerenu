USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCreditsList`;
DELIMITER $$
CREATE PROCEDURE `ClubCreditsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S CREDITS (Preplate; task 77, PLAN §4.22 steps 4-5): the treasurer and the president -- every member with a credit
    -- now (THOSE WHO LEFT FIRST: nothing will use theirs, it is paid back or moved), the credits paid back and moved (the newest 200).
    -- GET /clubs/:id/fees/credits. Codes: 117001 | 117002.
    -- Sets: credits { MemberID, MemberNo, Name, Surname, LeftDate, CreditCents, LastPayerName, LastPayerIban }, refunds, transfers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'credits' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`LeftDate`, CAST(c.`CreditCents` AS SIGNED) AS `CreditCents`,
        (SELECT p.`PayerName` FROM `Payments` p WHERE p.`MemberID` = m.`MemberID` AND p.`Status` = 'active' ORDER BY p.`PaidOn` DESC, p.`PaymentID` DESC LIMIT 1) AS `LastPayerName`,
        (SELECT t.`PartyIban` FROM `Payments` p INNER JOIN `BankTransactions` t ON t.`TransactionID` = p.`TransactionID`
            WHERE p.`MemberID` = m.`MemberID` AND p.`Status` = 'active' ORDER BY p.`PaidOn` DESC, p.`PaymentID` DESC LIMIT 1) AS `LastPayerIban`
        FROM `MemberCredits` c INNER JOIN `ClubMembers` m ON m.`MemberID` = c.`MemberID`
        WHERE c.`ClubID` = _ClubID AND c.`CreditCents` > 0
        ORDER BY (m.`LeftDate` IS NULL), m.`Surname`, m.`Name`
        LIMIT 2000;
    SELECT 'refunds' AS _set, r.`RefundID`, r.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, r.`Method`, r.`AmountCents`, r.`PayeeName`, r.`Status`, r.`PaidOn`,
        r.`CreatedByName`, r.`CreatedAt`
        FROM `CreditRefunds` r INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        WHERE r.`ClubID` = _ClubID ORDER BY (r.`Status` = 'prepared') DESC, r.`RefundID` DESC LIMIT 200;
    SELECT 'transfers' AS _set, t.`TransferID`, t.`FromMemberID`, fm.`Name` AS `FromName`, fm.`Surname` AS `FromSurname`, t.`ToMemberID`, tm.`Name` AS `ToName`,
        tm.`Surname` AS `ToSurname`, t.`AmountCents`, t.`AgreedByName`, t.`AgreedHow`, t.`AgreedOn`, t.`ByName`, t.`CreatedAt`
        FROM `CreditTransfers` t
        INNER JOIN `ClubMembers` fm ON fm.`MemberID` = t.`FromMemberID`
        INNER JOIN `ClubMembers` tm ON tm.`MemberID` = t.`ToMemberID`
        WHERE t.`ClubID` = _ClubID ORDER BY t.`TransferID` DESC LIMIT 200;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
