USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatementRematch`;
DELIMITER $$
CREATE PROCEDURE `ClubStatementRematch`(
    IN _UserID      INT UNSIGNED,
    IN _StatementID INT UNSIGNED
)
MyProc:BEGIN
    -- MATCH THE OPEN LINES AGAIN ("Ponovno upari"; task 14): THE TREASURER OR THE PRESIDENT. Every
    -- incoming line of the statement that is still suggested or unmatched goes through BankLineMatch once
    -- more -- after charges were issued, or after accepted matches taught new payers (PayerHints). An
    -- exact reference is paid at once as at import, EXCEPT on a line whose match was undone or which was
    -- reopened by hand (AutoOff: only a suggestion). Audited by the controller (statements.rematch).
    -- Codes: 117631 no such statement of a club of yours | 117002 | 117003 | 117004 | 117010.
    -- Sets: result { StatementID, ClubID, Lines, Matched, Suggested, Unmatched }, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myline, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mylines, mymatched INT UNSIGNED DEFAULT 0;
    DECLARE myafter VARCHAR(12) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT t.`TransactionID` FROM `BankTransactions` t
        WHERE t.`StatementID` = _StatementID AND t.`Direction` = 'in' AND t.`Status` IN ('suggested', 'unmatched') ORDER BY t.`TransactionID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubStatementRematch: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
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
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SET mydone = 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    START TRANSACTION;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myline;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        SET mylines = mylines + 1;
        CALL `BankLineMatch`(myline, _UserID, IFNULL(mybyname, ''), myafter);
        IF myafter = 'matched' THEN
            SET mymatched = mymatched + 1;
            SET mymember = IFNULL((SELECT p.`MemberID` FROM `BankTransactions` t INNER JOIN `Payments` p ON p.`PaymentID` = t.`PaymentID`
                                   WHERE t.`TransactionID` = myline LIMIT 1), 0);
            IF mymember > 0 THEN
                CALL `MemberFeeWatchersFill`(mymember);
            END IF;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    COMMIT;
    SELECT 'result' AS _set, _StatementID AS `StatementID`, myclub AS `ClubID`, mylines AS `Lines`, mymatched AS `Matched`,
        CAST(IFNULL(SUM(t.`Status` = 'suggested'), 0) AS UNSIGNED) AS `Suggested`, CAST(IFNULL(SUM(t.`Status` = 'unmatched'), 0) AS UNSIGNED) AS `Unmatched`
        FROM `BankTransactions` t WHERE t.`StatementID` = _StatementID AND t.`Direction` = 'in';
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
