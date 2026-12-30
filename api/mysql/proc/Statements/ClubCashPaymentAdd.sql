USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCashPaymentAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubCashPaymentAdd`(
    IN _UserID      INT UNSIGNED,
    IN _MemberID    INT UNSIGNED,
    IN _AmountCents INT UNSIGNED,
    IN _Allocations JSON,             -- [{ "ChargeID": n, "AmountCents": n }]; NULL or [] = the default rule
    IN _PayerName   VARCHAR(140),     -- who handed the money over, as typed
    IN _PaidOn      DATE,             -- NULL = today
    IN _Note        VARCHAR(300)
)
MyProc:BEGIN
    -- CASH FOR A FEE (PLAN §4.5 step 5, §9 question 13 -- the plan's recommendation: ONLY THE TREASURER
    -- AND THE PRESIDENT record cash; a coach who collects it hands it over; task 14), from srv or the
    -- app's "Klub" mode. ONE TRANSACTION: the next CONFIRMATION NUMBER of the club's year (CashNumberNext:
    -- a locked counter row, no gaps), the payment with the charges picked (or the default rule: the
    -- oldest open charges, the rest a credit), the charges' paid amounts, the credit rule, the treasury's
    -- hook (task 22's cash entry with the uplatnica number). Then the API mails the CONFIRMATION OF
    -- PAYMENT (PDF) to the member's payers (MemberPayersFill) -- only while the club may send to parents
    -- (ClubSendCheck 'parents': nothing in setup). Audited by the controller (statements.cash).
    -- Codes: 117501 no such member of a club of yours | 117002 | 117003 | 117004 | 117618 the amount
    --        | 117640 the day (not in the future, at most a year back) | 117641 | 117010.
    -- Sets: payment { PaymentID, ClubID, MemberID, AmountCents, PaidOn, ConfirmationNo, ConfirmationYear, AllocatedCents },
    --       mail { UserID, Email, LangID, Name, Surname } (empty in setup), watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode, mysend INT DEFAULT 0;
    DECLARE myclub, mypayment INT UNSIGNED DEFAULT 0;
    DECLARE myrest BIGINT DEFAULT 0;
    DECLARE myon DATE DEFAULT IFNULL(_PaidOn, CURDATE());
    DECLARE myjson JSON DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCashPaymentAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF myclub = 0 THEN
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
    IF IFNULL(_AmountCents, 0) = 0 OR _AmountCents > 100000000 THEN
        SELECT 117618 AS exit_code; LEAVE MyProc;
    END IF;
    IF myon > CURDATE() OR myon < CURDATE() - INTERVAL 366 DAY THEN
        SELECT 117640 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    IF _Allocations IS NULL OR JSON_LENGTH(_Allocations) = 0 THEN
        CALL `BankAllocationDefault`(_MemberID, 0, _AmountCents, myjson, myrest);
    ELSE
        SET myjson = _Allocations;
    END IF;
    CALL `PaymentMake`(myclub, _MemberID, 'cash', _AmountCents, myon, NULL, _PayerName, _Note, _UserID, mybyname, myjson, _UserID, mybyname, NULL, mypayment, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    SELECT 'payment' AS _set, p.`PaymentID`, p.`ClubID`, p.`MemberID`, p.`AmountCents`, p.`PaidOn`, p.`ConfirmationNo`, p.`ConfirmationYear`,
        CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS UNSIGNED) AS `AllocatedCents`
        FROM `Payments` p WHERE p.`PaymentID` = mypayment;
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    IF mysend = 0 THEN
        CALL `MemberPayersFill`(_MemberID);
        SELECT 'mail' AS _set, u.`UserID`, u.`Email`, u.`LangID`, u.`Name`, u.`Surname`
            FROM `tmpMemberPayers` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
            WHERE u.`Email` <> '' AND u.`DeletedAt` IS NULL ORDER BY u.`UserID`;
        DROP TEMPORARY TABLE IF EXISTS `tmpMemberPayers`;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    CALL `MemberFeeWatchersFill`(_MemberID);
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
