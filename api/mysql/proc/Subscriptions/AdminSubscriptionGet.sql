USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionGet`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionGet`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Today       DATE
)
MyProc:BEGIN
    -- One club's subscription for our admin (task 84). Codes: 115203 | 117001. Sets: AdminSubscriptionOut's.
    DECLARE mycode INT DEFAULT 0;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode = 0 AND NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = _ClubID AND c.`Status` <> 'requested') THEN
        SET mycode = 117001;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AdminSubscriptionOut`(_ClubID, _Today);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
