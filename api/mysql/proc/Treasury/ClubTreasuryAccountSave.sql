USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryAccountSave`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryAccountSave`(
    IN _UserID       INT UNSIGNED,
    IN _ClubID       INT UNSIGNED,
    IN _AccountID    INT UNSIGNED,
    IN _OpeningCents BIGINT,
    IN _OpeningDate  DATE
)
MyProc:BEGIN
    -- AN ACCOUNT'S OPENING BALANCE AND ITS DAY (PLAN §3.1 step 8, §4.14 step 1; task 22): THE TREASURER OR THE PRESIDENT. The cash
    -- box's lives in TreasuryAccounts; a bank account's on ClubBankAccounts (the same two columns Postavke kluba shows -- the
    -- IBAN itself stays the president's, behind the step-up). Not after a month of the account is CLOSED (117936); the day not
    -- in the future and, for the cash box, not after its first entry (117926: the box's balance counts from the opening); the
    -- cash box never opens below zero (117925). Audited by the controller (treasury.opening).
    -- Codes: 117001 | 117002 | 117401 | 117003 | 117004 | 117922 | 117925 | 117926 | 117936 | 117949.
    -- Sets: account { AccountID, Kind, OpeningCents, OpeningDate }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mykind VARCHAR(4) DEFAULT '';
    DECLARE mybank INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubTreasuryAccountSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117949 AS exit_code;
    END;
    CALL `TreasuryAccess`(_UserID, _ClubID, 1, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(_ClubID);
    SELECT a.`Kind`, IFNULL(a.`BankAccountID`, 0) INTO mykind, mybank FROM `TreasuryAccounts` a WHERE a.`AccountID` = _AccountID AND a.`ClubID` = _ClubID LIMIT 1;
    IF IFNULL(mykind, '') = '' THEN
        SELECT 117922 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `MonthClosings` mc WHERE mc.`AccountID` = _AccountID) THEN
        SELECT 117936 AS exit_code; LEAVE MyProc;
    END IF;
    IF _OpeningCents IS NULL OR ABS(_OpeningCents) > 10000000000 OR (mykind = 'cash' AND _OpeningCents < 0) THEN
        SELECT 117925 AS exit_code; LEAVE MyProc;
    END IF;
    IF _OpeningDate IS NULL OR _OpeningDate > mytoday OR _OpeningDate < DATE_SUB(mytoday, INTERVAL 10 YEAR)
            OR (mykind = 'cash' AND EXISTS (SELECT 1 FROM `TreasuryEntries` e WHERE (e.`AccountID` = _AccountID OR e.`ToAccountID` = _AccountID)
                                            AND e.`EntryDate` < _OpeningDate)) THEN
        SELECT 117926 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    IF mykind = 'cash' THEN
        UPDATE `TreasuryAccounts` SET `OpeningCents` = _OpeningCents, `OpeningDate` = _OpeningDate WHERE `AccountID` = _AccountID;
    ELSE
        UPDATE `ClubBankAccounts` SET `OpeningBalance` = _OpeningCents, `OpeningDate` = _OpeningDate WHERE `BankAccountID` = mybank;
    END IF;
    UPDATE `TreasuryAccounts` SET `UpdatedByUserID` = _UserID, `UpdatedByName` = IFNULL(mybyname, ''), `UpdatedAt` = NOW() WHERE `AccountID` = _AccountID;
    COMMIT;
    SELECT 'account' AS _set, _AccountID AS `AccountID`, mykind AS `Kind`, _OpeningCents AS `OpeningCents`, DATE_FORMAT(_OpeningDate, '%Y-%m-%d') AS `OpeningDate`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
