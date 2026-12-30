USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeIssueOne`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeIssueOne`(
    IN _UserID      INT UNSIGNED,
    IN _MemberID    INT UNSIGNED,
    IN _FeePlanID   INT UNSIGNED,
    IN _Period      CHAR(6),
    IN _AmountCents INT UNSIGNED,    -- NULL = the plan's amount with the member's discounts
    IN _DueDate     DATE             -- NULL = the plan's due day in the period's month
)
MyProc:BEGIN
    -- ISSUE ONE CHARGE BY HAND (PLAN §4.3 step 4: "a wrong amount is fixed by cancelling and
    -- issuing again"; task 12): THE TREASURER OR THE PRESIDENT, for one member, one plan of the
    -- club and one period -- the second half of "cancel and issue again", and a charge outside a
    -- run. The same rules as a run: ONE LIVE CHARGE PER (MEMBER, PLAN, PERIOD), the reference by
    -- FeeReference, never for a member who left. The club comes from the member's row. Audited by
    -- the controller as fees.charge-issue. Its slips (task 13): SlipsMakeForCharge in the same
    -- transaction -- an active club with a default account only; a charge that replaces a
    -- cancelled one makes the old slips' links say "Zamijenjeno".
    -- Codes: 117501 no such member of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117601 not a plan of that club | 117605 the period | 117610 that charge exists
    --        | 117614 the member left | 117618 the amount (zero, also after an exemption)
    --        | 117619 the reference does not fit.
    -- Sets: charge { ChargeID, ClubID, MemberID, PlanNo, Period, AmountCents, Reference, CreditCents (the member's credit it used: task 14), Slips, SlipsHeld: '' | setup | noAccount | noPayer }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymemberno, myplanno, mybase, mydisc, myamount INT UNSIGNED DEFAULT 0;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE myexempt TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrules JSON DEFAULT NULL;
    DECLARE myname VARCHAR(80) DEFAULT '';
    DECLARE mytype, myrhythm VARCHAR(12) DEFAULT '';
    DECLARE mydueday INT UNSIGNED DEFAULT 15;
    DECLARE myoneoff, mydue DATE DEFAULT NULL;
    DECLARE myref VARCHAR(22) DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myslips INT UNSIGNED DEFAULT 0;
    DECLARE myslipwhy VARCHAR(12) DEFAULT '';
    DECLARE mycredit INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChargeIssueOne: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`ClubID`, m.`MemberNo`, m.`LeftDate` INTO myclub, mymemberno, myleft FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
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
    IF myleft IS NOT NULL THEN
        SELECT 117614 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT p.`PlanNo`, p.`Name`, p.`IncomeType`, p.`Rhythm`, p.`DueDay`, p.`OneOffDate` INTO myplanno, myname, mytype, myrhythm, mydueday, myoneoff
        FROM `FeePlans` p WHERE p.`FeePlanID` = _FeePlanID AND p.`ClubID` = myclub LIMIT 1;
    IF IFNULL(myplanno, 0) = 0 THEN
        SELECT 117601 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Period, '') NOT REGEXP '^20[0-9]{2}(0[1-9]|1[0-2])$' THEN
        SELECT 117605 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Charges` ch WHERE ch.`MemberID` = _MemberID AND ch.`Kind` = 'fee' AND ch.`PlanNo` = myplanno
               AND (ch.`Live` = 1 OR (ch.`Instalments` > 0 AND ch.`InstalmentNo` = 0))   -- task 77: a split charge lives on in its parts
               AND (myrhythm = 'season' OR ch.`Period` = _Period)) THEN
        SELECT 117610 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `FeeMemberPlanAmount`(_MemberID, _FeePlanID, _Period, mybase, mydisc, myamount, myexempt, myrules);
    IF _AmountCents IS NOT NULL THEN
        SET myamount = _AmountCents, mydisc = IF(mybase > _AmountCents, mybase - _AmountCents, 0);
    END IF;
    IF myamount = 0 OR myamount > 100000000 THEN
        SELECT 117618 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `FeeReference`(mymemberno, _Period, myplanno, myref);
    IF myref IS NULL THEN
        SELECT 117619 AS exit_code; LEAVE MyProc;
    END IF;
    SET mydue = IFNULL(_DueDate, IF(myrhythm = 'one_off' AND myoneoff IS NOT NULL, myoneoff,
                                    STR_TO_DATE(CONCAT(_Period, '01'), '%Y%m%d') + INTERVAL (LEAST(GREATEST(mydueday, 1), 28) - 1) DAY));
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `DiscountCents`,
            `AmountCents`, `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _MemberID, 'fee', _FeePlanID, myplanno, myname, mytype, _Period, mybase, mydisc,
            myamount, mydue, CURDATE(), 'HR01', myref, 'open', _UserID, IFNULL(mybyname, ''));
    SET @mycharge = LAST_INSERT_ID();
    -- task 14: the member's credit pays it first (MemberCreditApply); a charge paid in full gets no slip.
    CALL `MemberCreditApply`(_MemberID, _UserID, mybyname, mycredit);
    CALL `SlipsMakeForCharge`(@mycharge, 0, myslips, myslipwhy);
    COMMIT;
    SELECT 'charge' AS _set, @mycharge AS `ChargeID`, myclub AS `ClubID`, _MemberID AS `MemberID`, myplanno AS `PlanNo`, _Period AS `Period`,
        myamount AS `AmountCents`, myref AS `Reference`, mycredit AS `CreditCents`, myslips AS `Slips`, IF(myslipwhy = 'notPayable', '', myslipwhy) AS `SlipsHeld`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
