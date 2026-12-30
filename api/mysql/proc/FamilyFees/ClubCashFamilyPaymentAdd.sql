USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCashFamilyPaymentAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubCashFamilyPaymentAdd`(
    IN _UserID         INT UNSIGNED,
    IN _MemberID       INT UNSIGNED,     -- the member whose card it was entered from
    IN _AmountCents    INT UNSIGNED,
    IN _Allocations    JSON,             -- [{ "ChargeID": n, "AmountCents": n }]: open charges of the member and their brothers and sisters
    IN _CreditMemberID INT UNSIGNED,     -- whose credit the rest is (one of them); 0 = _MemberID
    IN _PayerName      VARCHAR(140),
    IN _PaidOn         DATE,             -- NULL = today
    IN _Note           VARCHAR(300)
)
MyProc:BEGIN
    -- CASH IN THE HAND FOR A FAMILY, IN ONE ENTRY WITH ONE CONFIRMATION (task 77, PLAN §4.22 step 7): the treasurer or the
    -- president, as ClubCashPaymentAdd, for charges of the member AND THEIR BROTHERS AND SISTERS (FamilySiblingsFill). One group:
    -- one payment per member, ONE confirmation number, ONE uplatnica (PaymentGroupMake). The confirmation is mailed to the
    -- payers OF ALL OF THEM only (FamilyPayersFill: never a half-brother's other parent), and only when ClubSendCheck passes.
    -- POST /fees/members/:id/cash-family. Codes: 117501 | 117002 | 117003 | 117004 | 117618 the amount | 117640 the day
    --        | 118182 a charge not of the family, not open, more than is open, or more than the amount | 117641 | 117010.
    -- Sets: group { GroupID, ClubID, AmountCents, PaidOn, ConfirmationNo, ConfirmationYear, CreditMemberID }, payments, mail, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode, mysend INT DEFAULT 0;
    DECLARE myclub, mygroup, mycredit, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mycount, myok INT UNSIGNED DEFAULT 0;
    DECLARE mysum BIGINT DEFAULT 0;
    DECLARE myon DATE DEFAULT IFNULL(_PaidOn, CURDATE());
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCashFamilyPaymentAdd: ', IFNULL(@myerr, '')), 100));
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
    IF _Allocations IS NULL OR JSON_TYPE(_Allocations) <> 'ARRAY' OR JSON_LENGTH(_Allocations) = 0 THEN
        SELECT 118182 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `FamilySiblingsFill`(_MemberID);
    INSERT IGNORE INTO `tmpFamilySiblings` (`MemberID`) VALUES (_MemberID);
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
    CREATE TEMPORARY TABLE `tmpFamilySplit` (`Ord` INT UNSIGNED NOT NULL PRIMARY KEY, `MemberID` INT UNSIGNED NOT NULL, `ChargeID` INT UNSIGNED NOT NULL,
        `OpenCents` BIGINT NOT NULL, `AmountCents` BIGINT NOT NULL DEFAULT 0) ENGINE=MEMORY;
    INSERT INTO `tmpFamilySplit` (`Ord`, `MemberID`, `ChargeID`, `OpenCents`, `AmountCents`)
        SELECT ROW_NUMBER() OVER (ORDER BY ch.`DueDate`, ch.`ChargeID`), ch.`MemberID`, ch.`ChargeID`,
               CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED), j.`AmountCents`
        FROM JSON_TABLE(_Allocations, '$[*]' COLUMNS (
                `ChargeID`    INT UNSIGNED PATH '$.ChargeID' NULL ON EMPTY NULL ON ERROR,
                `AmountCents` BIGINT       PATH '$.AmountCents' NULL ON EMPTY NULL ON ERROR)) j
        INNER JOIN `Charges` ch ON ch.`ChargeID` = j.`ChargeID` AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly')
        INNER JOIN `tmpFamilySiblings` f ON f.`MemberID` = ch.`MemberID`
        WHERE j.`AmountCents` > 0 AND j.`AmountCents` <= CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED);
    SET mycount = JSON_LENGTH(_Allocations);
    SET myok = IFNULL((SELECT COUNT(DISTINCT s.`ChargeID`) FROM `tmpFamilySplit` s), 0);
    SET mysum = IFNULL((SELECT SUM(s.`AmountCents`) FROM `tmpFamilySplit` s), 0);
    SET mycredit = IF(IFNULL(_CreditMemberID, 0) > 0 AND EXISTS (SELECT 1 FROM `tmpFamilySiblings` f WHERE f.`MemberID` = _CreditMemberID), _CreditMemberID, _MemberID);
    IF myok <> mycount OR (SELECT COUNT(*) FROM `tmpFamilySplit`) <> mycount OR mysum > _AmountCents THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
        DROP TEMPORARY TABLE IF EXISTS `tmpFamilySiblings`;
        DROP TEMPORARY TABLE IF EXISTS `tmpSiblingPayers`;
        SELECT 118182 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    CALL `PaymentGroupMake`(myclub, 'cash', _AmountCents, myon, NULL, NULL, mycredit, _AmountCents - mysum, _PayerName, _Note, _UserID, mybyname,
        _UserID, mybyname, mygroup, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySplit`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySiblings`;
    DROP TEMPORARY TABLE IF EXISTS `tmpSiblingPayers`;
    SELECT 'group' AS _set, g.`GroupID`, g.`ClubID`, g.`AmountCents`, g.`PaidOn`, g.`ConfirmationNo`, g.`ConfirmationYear`, g.`CreditMemberID`,
        (SELECT MIN(p.`PaymentID`) FROM `Payments` p WHERE p.`GroupID` = g.`GroupID`) AS `PaymentID`
        FROM `PaymentGroups` g WHERE g.`GroupID` = mygroup;
    SELECT 'payments' AS _set, p.`PaymentID`, p.`MemberID`, p.`AmountCents`,
        CAST(IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS UNSIGNED) AS `AllocatedCents`
        FROM `Payments` p WHERE p.`GroupID` = mygroup ORDER BY p.`PaymentID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilyMembers`;
    CREATE TEMPORARY TABLE `tmpFamilyMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpFamilyMembers` (`MemberID`) SELECT p.`MemberID` FROM `Payments` p WHERE p.`GroupID` = mygroup;
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    IF mysend = 0 THEN
        CALL `FamilyPayersFill`();
        SELECT 'mail' AS _set, u.`UserID`, u.`Email`, u.`LangID`, u.`Name`, u.`Surname`
            FROM `tmpFamilyPayers` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
            WHERE u.`Email` <> '' AND u.`DeletedAt` IS NULL ORDER BY u.`UserID`;
        DROP TEMPORARY TABLE IF EXISTS `tmpFamilyPayers`;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    SET mymember = IFNULL((SELECT MIN(f.`MemberID`) FROM `tmpFamilyMembers` f), 0);
    WHILE mymember > 0 DO
        CALL `MemberFeeWatchersFill`(mymember);
        SET mymember = IFNULL((SELECT MIN(f.`MemberID`) FROM `tmpFamilyMembers` f WHERE f.`MemberID` > mymember), 0);
    END WHILE;
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilyMembers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
