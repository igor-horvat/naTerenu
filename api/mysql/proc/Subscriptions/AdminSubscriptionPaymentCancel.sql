USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionPaymentCancel`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionPaymentCancel`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Today       DATE,
    IN _PaymentID   INT UNSIGNED,
    IN _Reason      VARCHAR(300)
)
MyProc:BEGIN
    -- A PAYMENT TYPED WRONG IS CANCELLED WITH A REASON, never deleted (task 84, PLAN §4.29; behind the step-up, audited 'subscription.payment-cancel'):
    -- the LAST one only, because the periods follow each other. Its days are unpaid again; the counts of periods that had not begun are
    -- taken again.
    -- Codes: 115203 | 117411 no such payment of this club | 117412 not the last one, or cancelled already | 117413 no reason (3 to 300 characters) |
    -- 117010 rolled back. Sets: AdminSubscriptionOut's.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE myuntil DATE DEFAULT NULL;
    DECLARE mycancelled DATETIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminSubscriptionPaymentCancel: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode = 0 AND CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) < 3 THEN
        SET mycode = 117413;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT s.`ClubID` INTO mylock FROM `ClubSubscriptions` s WHERE s.`ClubID` = _ClubID FOR UPDATE;
    SELECT p.`PeriodUntil`, p.`CancelledAt` INTO myuntil, mycancelled FROM `SubscriptionPayments` p WHERE p.`PaymentID` = _PaymentID AND p.`ClubID` = _ClubID FOR UPDATE;
    IF myuntil IS NULL THEN
        SET mycode = 117411;
    ELSEIF mycancelled IS NOT NULL
        OR EXISTS (SELECT 1 FROM `SubscriptionPayments` p WHERE p.`ClubID` = _ClubID AND p.`CancelledAt` IS NULL AND p.`PeriodUntil` > myuntil) THEN
        SET mycode = 117412;
    END IF;
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `SubscriptionPayments` SET `CancelledAt` = NOW(), `CancelledByUserID` = _AdminUserID, `CancelReason` = LEFT(TRIM(_Reason), 300)
        WHERE `PaymentID` = _PaymentID;
    DELETE k FROM `SubscriptionCounts` k INNER JOIN `SubscriptionPayments` p ON p.`PaymentID` = _PaymentID
        WHERE k.`ClubID` = _ClubID AND k.`PeriodFrom` > _Today AND k.`PeriodFrom` BETWEEN p.`PeriodFrom` AND p.`PeriodUntil`;
    COMMIT;
    CALL `AdminSubscriptionOut`(_ClubID, _Today);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
