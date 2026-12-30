USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryEntryStorno`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryEntryStorno`(
    IN _UserID  INT UNSIGNED,
    IN _EntryID INT UNSIGNED,
    IN _Reason  VARCHAR(300)
)
MyProc:BEGIN
    -- STORNO (PLAN §4.14 steps 4-5, §5.12: "a numbered cash entry is never deleted"; task 22): THE TREASURER OR THE PRESIDENT
    -- of the entry's club, WITH A REASON (at least 3 characters). ONE TRANSACTION: the storno entry (TreasuryEntryStornoDo: the
    -- amount negative, dated today -- also for an entry of a CLOSED month: that is how a closed month is corrected --, a cash
    -- entry's with the next number of the same kind); BOTH ROWS STAY. An entry of a statement line frees the line at once
    -- (TreasuryLineRelease: an outgoing line gets a new suggested expense to type again; an incoming one goes back to unmatched).
    -- A PAYMENT'S ENTRY is storno'd by undoing the payment (Izvadci i uplate: 117930); a suggested expense is typed, not storno'd.
    -- Audited by the controller (treasury.storno).
    -- Codes: 117921 | 117002 | 117401 | 117003 | 117004 | 117929 storno'd / a storno | 117930 a payment's | 117931 the reason |
    --        117932 a suggested one | 117949.
    -- Sets: entry (the original), storno, cash { NegativeDays, FirstNegativeDay, LowestCents }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myof, myby, myline, mystorno, mycash INT UNSIGNED DEFAULT 0;
    DECLARE mystatus, mysource VARCHAR(10) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubTreasuryEntryStorno: ', IFNULL(@myerr, '')), 100));
        SELECT 117949 AS exit_code;
    END;
    SELECT e.`ClubID`, IFNULL(e.`StornoOfEntryID`, 0), IFNULL(e.`StornoByEntryID`, 0), e.`Status`, e.`Source`, IFNULL(e.`TransactionID`, 0)
        INTO myclub, myof, myby, mystatus, mysource, myline
        FROM `TreasuryEntries` e WHERE e.`EntryID` = _EntryID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccess`(_UserID, myclub, 1, mycode);
    IF mycode = 117001 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mysource = 'payment' THEN
        SELECT 117930 AS exit_code; LEAVE MyProc;
    END IF;
    IF mysource = 'refund' THEN
        SELECT 118181 AS exit_code; LEAVE MyProc;   -- task 77: a credit paid back is cancelled on the member's card
    END IF;
    IF myof > 0 OR myby > 0 THEN
        SELECT 117929 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'suggested' THEN
        SELECT 117932 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 117931 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    CALL `TreasuryEntryStornoDo`(_EntryID, _UserID, mybyname, myreason, mystorno);
    IF myline > 0 AND EXISTS (SELECT 1 FROM `BankTransactions` t WHERE t.`TransactionID` = myline AND t.`TreasuryEntryID` = _EntryID) THEN
        CALL `TreasuryLineRelease`(myline, _UserID, mybyname);
    END IF;
    COMMIT;
    SELECT 'entry' AS _set, e.`EntryID`, e.`ClubID`, e.`AccountID`, e.`Kind`, e.`AmountCents`, e.`StornoByEntryID`, e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`
        FROM `TreasuryEntries` e WHERE e.`EntryID` = _EntryID;
    SELECT 'storno' AS _set, e.`EntryID`, e.`ClubID`, e.`AccountID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, e.`Kind`, e.`AmountCents`,
        e.`StornoOfEntryID`, e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`
        FROM `TreasuryEntries` e WHERE e.`EntryID` = mystorno;
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = myclub AND a.`Kind` = 'cash' LIMIT 1), 0);
    CALL `TreasuryCashDaysFill`(mycash);
    SELECT 'cash' AS _set, CAST(COUNT(*) AS UNSIGNED) AS `NegativeDays`, DATE_FORMAT(MIN(d.`Day`), '%Y-%m-%d') AS `FirstNegativeDay`, MIN(d.`BalanceCents`) AS `LowestCents`
        FROM `tmpTreasDays` d WHERE d.`BalanceCents` < 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasDays`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
