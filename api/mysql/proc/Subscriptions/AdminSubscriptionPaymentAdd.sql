USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionPaymentAdd`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionPaymentAdd`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Today       DATE,
    IN _From        DATE,               -- the first unpaid day the console showed: another one = somebody recorded meanwhile
    IN _Periods     SMALLINT UNSIGNED,  -- how many months or years it pays, 1 to 36
    IN _PaidOn      DATE,
    IN _AmountCents INT UNSIGNED,
    IN _InvoiceNo   VARCHAR(40),
    IN _Note        VARCHAR(300)
)
MyProc:BEGIN
    -- OUR STAFF RECORD A PAYMENT BY HAND (task 84, PLAN §4.29; behind the step-up, audited 'subscription.payment'): it pays the next _Periods periods
    -- from the first unpaid day, the late ones first. The amount is what came, whatever was expected (both are kept). The counts of the paid
    -- periods are kept (SubscriptionCounts), also of one that has not begun yet. Two of our staff at once, or a second tap: the club's row is
    -- locked and the second one gets 117409.
    -- Codes: 115203 | 117001 | 117408 nothing to pay (the free plan with no add-on, or the club has not begun) | 117409 | 117410 the day it was paid
    -- (not in the future) or the number of periods | 117010 rolled back. Sets: AdminSubscriptionOut's.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE mynext, myuntil DATE DEFAULT NULL;
    DECLARE myanchor, myplan, mycourts, mydue TINYINT UNSIGNED DEFAULT 0;
    DECLARE myperiod VARCHAR(5) DEFAULT 'month';
    DECLARE myexpected INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminSubscriptionPaymentAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode = 0 AND NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = _ClubID AND c.`Status` <> 'requested') THEN
        SET mycode = 117001;
    ELSEIF mycode = 0 AND (_PaidOn IS NULL OR _PaidOn > _Today OR _PaidOn < '2026-01-01' OR IFNULL(_Periods, 0) NOT BETWEEN 1 AND 36) THEN
        SET mycode = 117410;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT s.`ClubID` INTO mylock FROM `ClubSubscriptions` s WHERE s.`ClubID` = _ClubID FOR UPDATE;
    CALL `SubscriptionCountsKeep`(_ClubID, _Today);
    SELECT t.`NextFrom`, t.`AnchorDay`, t.`Period`, t.`PlanID`, t.`Courts`, t.`Due` INTO mynext, myanchor, myperiod, myplan, mycourts, mydue
        FROM `tmpSubscription` t LIMIT 1;
    IF mynext IS NULL OR mydue = 0 THEN
        SET mycode = 117408;
    ELSEIF NOT (mynext <=> _From) THEN
        SET mycode = 117409;
    END IF;
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `SubscriptionPeriodsFill`(_Periods, NULL, _Today);
    SELECT MAX(n.`PeriodUntil`), SUM(n.`AmountCents`) INTO myuntil, myexpected FROM `tmpPeriods` n;
    INSERT IGNORE INTO `SubscriptionCounts` (`ClubID`, `PeriodFrom`, `Members`, `CourtCount`, `CountedOn`)
        SELECT n.`ClubID`, n.`PeriodFrom`, n.`Members`, n.`CourtCount`, _Today FROM `tmpPeriods` n;
    INSERT INTO `SubscriptionPayments` (`ClubID`, `PaidOn`, `AmountCents`, `ExpectedCents`, `PlanID`, `Courts`, `Period`, `Periods`, `PeriodFrom`, `PeriodUntil`,
                                        `AnchorDay`, `InvoiceNo`, `Note`, `RecordedAt`, `RecordedByUserID`)
        VALUES (_ClubID, _PaidOn, _AmountCents, myexpected, myplan, mycourts, myperiod, _Periods, mynext, myuntil, myanchor,
                LEFT(TRIM(IFNULL(_InvoiceNo, '')), 40), LEFT(TRIM(IFNULL(_Note, '')), 300), NOW(), _AdminUserID);
    COMMIT;
    CALL `AdminSubscriptionOut`(_ClubID, _Today);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
