USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCreditTransfer`;
DELIMITER $$
CREATE PROCEDURE `ClubCreditTransfer`(
    IN _UserID         INT UNSIGNED,
    IN _FromMemberID   INT UNSIGNED,
    IN _ToMemberID     INT UNSIGNED,
    IN _AmountCents    INT UNSIGNED,
    IN _AgreedByUserID INT UNSIGNED,   -- the payer who agreed: one of the two members' common payers
    IN _AgreedHow      VARCHAR(10),    -- in_person | phone | email | message
    IN _AgreedOn       DATE,
    IN _Note           VARCHAR(300)
)
MyProc:BEGIN
    -- MOVE A CREDIT TO A BROTHER OR SISTER (PLAN §4.22 step 4: "only when the payer agrees, and this is logged"; task 77): the
    -- treasurer or the president moves part or all of a member's credit to ANOTHER MEMBER OF THE CLUB WHO SHARES A PAYER with
    -- them (FamilySiblingsFill), naming which of those payers agreed, how and when. One transaction: the giver's line (Kind
    -- transfer_out, paid at once by the credit: MemberCreditSpend), the receiver's (Kind transfer_in: a credit, used at once on
    -- the receiver's open charges by MemberCreditApply), the CreditTransfers row. Audited by the controller (fees.credit-transfer).
    -- POST /fees/members/:id/credit-transfer.
    -- Codes: 117501 | 117002 | 117003 | 117004 | 118177 not another member of the club | 118178 not a brother or sister, or the
    --        payer is not one of their common payers | 118179 more than the credit | 118180 how or when it was agreed | 117010.
    -- Sets: transfer { TransferID, FromMemberID, ToMemberID, AmountCents, OutChargeID, InChargeID, AgreedByName, AgreedHow, AgreedOn }, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mytoclub, mylock, myout, myin, mytransfer INT UNSIGNED DEFAULT 0;
    DECLARE mycredit BIGINT DEFAULT 0;
    DECLARE myapplied INT UNSIGNED DEFAULT 0;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myperiod CHAR(6) DEFAULT DATE_FORMAT(CURDATE(), '%Y%m');
    DECLARE mybyname, myagreedname VARCHAR(101) DEFAULT '';
    DECLARE myfromshort, mytoshort VARCHAR(140) DEFAULT '';
    DECLARE myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCreditTransfer: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`ClubID`, CONCAT(m.`Name`, ' ', LEFT(m.`Surname`, 1), '.') INTO myclub, myfromshort FROM `ClubMembers` m WHERE m.`MemberID` = _FromMemberID LIMIT 1;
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
    SELECT m.`ClubID`, CONCAT(m.`Name`, ' ', LEFT(m.`Surname`, 1), '.') INTO mytoclub, mytoshort FROM `ClubMembers` m WHERE m.`MemberID` = _ToMemberID LIMIT 1;
    IF IFNULL(mytoclub, 0) <> myclub OR _ToMemberID = _FromMemberID THEN
        SELECT 118177 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_AgreedHow, '') NOT IN ('in_person', 'phone', 'email', 'message') OR _AgreedOn IS NULL
       OR _AgreedOn > CURDATE() OR _AgreedOn < CURDATE() - INTERVAL 366 DAY THEN
        SELECT 118180 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `FamilySiblingsFill`(_FromMemberID);
    SET myok = IF(EXISTS (SELECT 1 FROM `tmpSiblingPayers` s WHERE s.`MemberID` = _ToMemberID AND s.`UserID` = _AgreedByUserID), 1, 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySiblings`;
    DROP TEMPORARY TABLE IF EXISTS `tmpSiblingPayers`;
    IF myok = 0 THEN
        SELECT 118178 AS exit_code; LEAVE MyProc;
    END IF;
    SET mycredit = IFNULL((SELECT c.`CreditCents` FROM `MemberCredits` c WHERE c.`MemberID` = _FromMemberID), 0);
    IF IFNULL(_AmountCents, 0) = 0 OR _AmountCents > mycredit THEN
        SELECT 118179 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myagreedname FROM `Users` u WHERE u.`UserID` = _AgreedByUserID LIMIT 1;
    START TRANSACTION;
    SELECT COUNT(*) INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` IN (_FromMemberID, _ToMemberID) ORDER BY m.`MemberID` FOR UPDATE;
    CALL `CreditPlanNoNext`(_FromMemberID, myperiod, myplanno);
    IF myplanno = 0 THEN
        ROLLBACK;
        SELECT 118179 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `AmountCents`, `PaidCents`,
            `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _FromMemberID, 'transfer_out', NULL, myplanno, LEFT(CONCAT('Preplata prenesena: ', mytoshort), 80), 'other', myperiod,
            _AmountCents, _AmountCents, 0, CURDATE(), CURDATE(), '', '', 'open', _UserID, IFNULL(mybyname, ''));
    SET myout = LAST_INSERT_ID();
    CALL `MemberCreditSpend`(_FromMemberID, myout, _UserID, mybyname, myapplied);
    IF IFNULL(myapplied, 0) <> _AmountCents THEN
        ROLLBACK;
        SELECT 118179 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `CreditPlanNoNext`(_ToMemberID, myperiod, myplanno);
    IF myplanno = 0 THEN
        ROLLBACK;
        SELECT 118179 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `AmountCents`, `PaidCents`,
            `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _ToMemberID, 'transfer_in', NULL, myplanno, LEFT(CONCAT('Preplata od: ', myfromshort), 80), 'other', myperiod,
            _AmountCents, _AmountCents, 0, CURDATE(), CURDATE(), '', '', 'open', _UserID, IFNULL(mybyname, ''));
    SET myin = LAST_INSERT_ID();
    INSERT INTO `CreditTransfers` (`ClubID`, `FromMemberID`, `ToMemberID`, `AmountCents`, `OutChargeID`, `InChargeID`, `AgreedByUserID`, `AgreedByName`,
            `AgreedHow`, `AgreedOn`, `Note`, `ByUserID`, `ByName`)
        VALUES (myclub, _FromMemberID, _ToMemberID, _AmountCents, myout, myin, _AgreedByUserID, IFNULL(myagreedname, ''), _AgreedHow, _AgreedOn,
            LEFT(TRIM(IFNULL(_Note, '')), 300), _UserID, IFNULL(mybyname, ''));
    SET mytransfer = LAST_INSERT_ID();
    CALL `MemberCreditApply`(_ToMemberID, _UserID, mybyname, myapplied);
    COMMIT;
    SELECT 'transfer' AS _set, t.`TransferID`, t.`ClubID`, t.`FromMemberID`, t.`ToMemberID`, t.`AmountCents`, t.`OutChargeID`, t.`InChargeID`, t.`AgreedByName`,
        t.`AgreedHow`, t.`AgreedOn`, myapplied AS `UsedCents`
        FROM `CreditTransfers` t WHERE t.`TransferID` = mytransfer;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    CALL `MemberFeeWatchersFill`(_FromMemberID);
    CALL `MemberFeeWatchersFill`(_ToMemberID);
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
