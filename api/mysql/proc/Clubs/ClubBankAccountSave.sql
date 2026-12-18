USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBankAccountSave`;
DELIMITER $$
CREATE PROCEDURE `ClubBankAccountSave`(
    IN _UserID         INT UNSIGNED,
    IN _ClubID         INT UNSIGNED,
    IN _BankAccountID  INT UNSIGNED,     -- 0 = a new account
    IN _Iban           VARCHAR(34),      -- checked (mod 97) and normalised by the API
    IN _BankName       VARCHAR(100),
    IN _HolderName     VARCHAR(200),
    IN _OpeningBalance BIGINT,           -- euro cents
    IN _OpeningDate    DATE,
    IN _IsDefault      TINYINT UNSIGNED,
    IN _Active         TINYINT UNSIGNED
)
MyProc:BEGIN
    -- The club's IBAN, added or changed (PLAN §3.1 step 4): ONLY THE PRESIDENT, and the route
    -- demands the password step-up (PLAN §2.5). Money goes straight to this account, so a
    -- changed IBAN is the one change a thief wants. Exactly one active account is the default.
    -- Codes: 117001 | 117002 | 117003 / 117004 (ClubWriteCheck) | 117019 no such account here |
    --        117018 that IBAN is already one of the club's | 117936 the opening balance of an account with a CLOSED
    --        month of the treasury (task 22: a closed month never changes) | 117010 rolled back.
    -- Sets: bankAccount { BankAccountID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubBankAccountSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_BankAccountID, 0) > 0 AND NOT EXISTS (
        SELECT 1 FROM `ClubBankAccounts` b WHERE b.`BankAccountID` = _BankAccountID AND b.`ClubID` = _ClubID) THEN
        SELECT 117019 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `ClubBankAccounts` b
               WHERE b.`ClubID` = _ClubID AND b.`Iban` = _Iban AND b.`BankAccountID` <> IFNULL(_BankAccountID, 0)) THEN
        SELECT 117018 AS exit_code; LEAVE MyProc;
    END IF;
    -- the treasury (task 22): once a month of this account is closed, its opening balance is fixed
    IF IFNULL(_BankAccountID, 0) > 0 AND EXISTS (
        SELECT 1 FROM `ClubBankAccounts` b INNER JOIN `TreasuryAccounts` ta ON ta.`BankAccountID` = b.`BankAccountID`
            INNER JOIN `MonthClosings` mc ON mc.`AccountID` = ta.`AccountID`
        WHERE b.`BankAccountID` = _BankAccountID
          AND (b.`OpeningBalance` <> IFNULL(_OpeningBalance, 0) OR NOT (b.`OpeningDate` <=> _OpeningDate))) THEN
        SELECT 117936 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF IFNULL(_BankAccountID, 0) > 0 THEN
        UPDATE `ClubBankAccounts` SET `Iban` = _Iban, `BankName` = LEFT(TRIM(IFNULL(_BankName, '')), 100),
               `HolderName` = LEFT(TRIM(IFNULL(_HolderName, '')), 200), `OpeningBalance` = IFNULL(_OpeningBalance, 0),
               `OpeningDate` = _OpeningDate, `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1)
            WHERE `BankAccountID` = _BankAccountID;
        SET myid = _BankAccountID;
    ELSE
        INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `HolderName`, `OpeningBalance`, `OpeningDate`, `Active`)
            VALUES (_ClubID, _Iban, LEFT(TRIM(IFNULL(_BankName, '')), 100), LEFT(TRIM(IFNULL(_HolderName, '')), 200),
                    IFNULL(_OpeningBalance, 0), _OpeningDate, IF(IFNULL(_Active, 1) = 0, 0, 1));
        SET myid = LAST_INSERT_ID();
    END IF;
    -- One default among the active ones: the one just named, else the first active.
    IF IFNULL(_IsDefault, 0) = 1 AND IFNULL(_Active, 1) <> 0 THEN
        UPDATE `ClubBankAccounts` SET `IsDefault` = IF(`BankAccountID` = myid, 1, 0) WHERE `ClubID` = _ClubID;
    ELSE
        UPDATE `ClubBankAccounts` SET `IsDefault` = 0 WHERE `ClubID` = _ClubID AND (`Active` = 0 OR `BankAccountID` = myid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID AND b.`IsDefault` = 1) THEN
        UPDATE `ClubBankAccounts` SET `IsDefault` = 1
            WHERE `ClubID` = _ClubID AND `Active` = 1 ORDER BY `BankAccountID` LIMIT 1;
    END IF;
    COMMIT;
    SELECT 'bankAccount' AS _set, myid AS `BankAccountID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
