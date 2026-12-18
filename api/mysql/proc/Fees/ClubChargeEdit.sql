USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeEdit`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeEdit`(
    IN _UserID      INT UNSIGNED,
    IN _ChargeID    INT UNSIGNED,
    IN _AmountCents INT UNSIGNED,    -- NULL = keep
    IN _DueDate     DATE             -- NULL = keep
)
MyProc:BEGIN
    -- CHANGE AN ISSUED CHARGE'S AMOUNT OR DUE DATE (PLAN §4.3 step 4, §5.12; task 12): THE
    -- TREASURER OR THE PRESIDENT, and ONLY WHILE NOTHING WAS PAID ON IT -- AN ISSUED CHARGE WITH A
    -- PAYMENT IS NEVER EDITED (117611: cancel it and issue again). The reference never changes.
    -- Who changed it and when is written on the row; audited by the controller as
    -- fees.charge-edit with the old and the new amount.
    -- Codes: 117609 no such charge of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117611 it has a payment | 117613 cancelled or written off | 117618 the amount.
    -- Sets: charge { ChargeID, ClubID, MemberID, OldAmountCents, AmountCents, OldDueDate, DueDate }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, myold, mypaid, mybase INT UNSIGNED DEFAULT 0;
    DECLARE mychargestatus VARCHAR(12) DEFAULT '';
    DECLARE myolddue DATE DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myslips INT UNSIGNED DEFAULT 0;
    DECLARE myslipwhy VARCHAR(12) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChargeEdit: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT ch.`ClubID`, ch.`MemberID`, ch.`AmountCents`, ch.`PaidCents`, ch.`BaseCents`, ch.`Status`, ch.`DueDate`
        INTO myclub, mymember, myold, mypaid, mybase, mychargestatus, myolddue
        FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117609 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117609 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mychargestatus IN ('cancelled', 'written_off') THEN
        SELECT 117613 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypaid > 0 OR mychargestatus <> 'open' THEN
        SELECT 117611 AS exit_code; LEAVE MyProc;
    END IF;
    IF _AmountCents IS NOT NULL AND (_AmountCents = 0 OR _AmountCents > 100000000) THEN
        SELECT 117618 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    UPDATE `Charges` SET `AmountCents` = IFNULL(_AmountCents, `AmountCents`),
           `DiscountCents` = IF(_AmountCents IS NULL, `DiscountCents`, IF(`BaseCents` > _AmountCents, `BaseCents` - _AmountCents, 0)),
           `DueDate` = IFNULL(_DueDate, `DueDate`), `StatusByUserID` = _UserID, `StatusByName` = IFNULL(mybyname, ''), `StatusAt` = NOW()
        WHERE `ChargeID` = _ChargeID AND `Status` = 'open' AND `PaidCents` = 0;
    -- task 13: A CHANGED AMOUNT IS A NEW SLIP (the mailed PDF and its barcode carry the old one):
    -- the charge's slips are replaced and new ones queued (an active club with a default account).
    -- A new due date only: the link and "Plati" show it at once, nothing is sent again.
    IF _AmountCents IS NOT NULL AND _AmountCents <> myold THEN
        CALL `SlipsMakeForCharge`(_ChargeID, 1, myslips, myslipwhy);
    END IF;
    COMMIT;
    SELECT 'charge' AS _set, _ChargeID AS `ChargeID`, myclub AS `ClubID`, mymember AS `MemberID`, myold AS `OldAmountCents`,
        IFNULL(_AmountCents, myold) AS `AmountCents`, myolddue AS `OldDueDate`, IFNULL(_DueDate, myolddue) AS `DueDate`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
