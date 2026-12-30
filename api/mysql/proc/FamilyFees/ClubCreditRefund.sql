USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCreditRefund`;
DELIMITER $$
CREATE PROCEDURE `ClubCreditRefund`(
    IN _UserID      INT UNSIGNED,
    IN _MemberID    INT UNSIGNED,
    IN _Method      VARCHAR(6),        -- cash | bank
    IN _AmountCents INT UNSIGNED,
    IN _PayeeName   VARCHAR(140),      -- who gets it
    IN _PayeeIban   VARCHAR(34),       -- bank: their IBAN (checked by the controller; spaces taken out)
    IN _Description VARCHAR(140),
    IN _PaidOn      DATE,              -- cash: the day it was handed over (NULL = today)
    IN _Note        VARCHAR(300)
)
MyProc:BEGIN
    -- PAY A MEMBER'S CREDIT BACK (povrat preplate; PLAN §4.22 step 5, §4.3 step 6; task 77): THE TREASURER OR THE PRESIDENT, by
    -- bank or in cash, up to the member's credit (a member who left too). THE APP PREPARES THE DATA; IT NEVER SENDS MONEY. One
    -- transaction: the refund's own charge (Kind refund, no reference: CreditPlanNoNext) paid at once by the credit
    -- (MemberCreditSpend), the CreditRefunds row; CASH: paid now -- the cash box's ISPLATNICA (type refund, Source refund, the
    -- member on it); BANK: prepared -- the data to copy into the club's internet banking (ClubCreditRefundGet), paid when the
    -- statement's outgoing line comes (CreditRefundLineLink). Audited by the controller (fees.credit-refund).
    -- POST /fees/members/:id/refunds.
    -- Codes: 117501 | 117002 | 117003 | 117004 | 118174 more than the credit | 118175 the method, the payee or the IBAN
    --        | 117640 the day | 117010. Sets: refund (ClubCreditRefundGet's), watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mylock, mycharge, myrefund, myacc, myentry INT UNSIGNED DEFAULT 0;
    DECLARE mycredit BIGINT DEFAULT 0;
    DECLARE myapplied INT UNSIGNED DEFAULT 0;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myon DATE DEFAULT IFNULL(_PaidOn, CURDATE());
    DECLARE myperiod CHAR(6) DEFAULT DATE_FORMAT(CURDATE(), '%Y%m');
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mymembername VARCHAR(140) DEFAULT '';
    DECLARE mypayee VARCHAR(140) DEFAULT LEFT(TRIM(IFNULL(_PayeeName, '')), 140);
    DECLARE myiban VARCHAR(34) DEFAULT UPPER(REPLACE(TRIM(IFNULL(_PayeeIban, '')), ' ', ''));
    DECLARE mydesc VARCHAR(140) DEFAULT LEFT(TRIM(IFNULL(_Description, '')), 140);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCreditRefund: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`ClubID`, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 140) INTO myclub, mymembername FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Method, '') NOT IN ('cash', 'bank') OR CHAR_LENGTH(mypayee) < 2
       OR (_Method = 'bank' AND NOT (myiban REGEXP '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$')) THEN
        SELECT 118175 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Method = 'cash' AND (myon > CURDATE() OR myon < CURDATE() - INTERVAL 366 DAY) THEN
        SELECT 117640 AS exit_code; LEAVE MyProc;
    END IF;
    SET mycredit = IFNULL((SELECT c.`CreditCents` FROM `MemberCredits` c WHERE c.`MemberID` = _MemberID), 0);
    IF IFNULL(_AmountCents, 0) = 0 OR _AmountCents > mycredit THEN
        SELECT 118174 AS exit_code; LEAVE MyProc;
    END IF;
    IF mydesc = '' THEN
        SET mydesc = LEFT(CONCAT('Povrat preplate ', mymembername), 140);
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID FOR UPDATE;
    CALL `CreditPlanNoNext`(_MemberID, myperiod, myplanno);
    IF myplanno = 0 THEN
        ROLLBACK;
        SELECT 118174 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `AmountCents`, `PaidCents`,
            `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _MemberID, 'refund', NULL, myplanno, IF(_Method = 'cash', 'Povrat preplate (gotovina)', 'Povrat preplate (banka)'), 'other', myperiod,
            _AmountCents, _AmountCents, 0, CURDATE(), CURDATE(), '', '', 'open', _UserID, IFNULL(mybyname, ''));
    SET mycharge = LAST_INSERT_ID();
    CALL `MemberCreditSpend`(_MemberID, mycharge, _UserID, mybyname, myapplied);
    IF IFNULL(myapplied, 0) <> _AmountCents THEN
        ROLLBACK;
        SELECT 118174 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `CreditRefunds` (`ClubID`, `MemberID`, `ChargeID`, `Method`, `AmountCents`, `PayeeName`, `PayeeIban`, `Description`, `Note`, `Status`, `PaidOn`,
            `CreatedByUserID`, `CreatedByName`)
        VALUES (myclub, _MemberID, mycharge, _Method, _AmountCents, mypayee, IF(_Method = 'bank', myiban, ''), mydesc, LEFT(TRIM(IFNULL(_Note, '')), 300),
            IF(_Method = 'cash', 'paid', 'prepared'), IF(_Method = 'cash', myon, NULL), _UserID, IFNULL(mybyname, ''));
    SET myrefund = LAST_INSERT_ID();
    IF _Method = 'cash' THEN
        CALL `TreasuryAccountsEnsure`(myclub);
        SET myacc = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = myclub AND a.`Kind` = 'cash' LIMIT 1), 0);
        IF myacc > 0 THEN
            CALL `TreasuryEntryInsert`(myclub, myacc, NULL, myon, 'out', _AmountCents, 'refund', 'booked', 'refund', LEFT(CONCAT('Povrat preplate: ', mymembername), 300),
                mypayee, NULL, NULL, '', _MemberID, NULL, NULL, NULL, _UserID, IFNULL(mybyname, ''), myentry);
            UPDATE `CreditRefunds` SET `TreasuryEntryID` = myentry WHERE `RefundID` = myrefund;
        END IF;
    END IF;
    COMMIT;
    CALL `CreditRefundSets`(myrefund);
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    CALL `MemberFeeWatchersFill`(_MemberID);
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
