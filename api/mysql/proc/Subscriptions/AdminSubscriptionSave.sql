USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionSave`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionSave`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Today       DATE,
    IN _PlanID      TINYINT UNSIGNED,    -- ClubPlans: 1 free, 2 uprava
    IN _Courts      TINYINT UNSIGNED,    -- 1 = with the add-on Tereni
    IN _Pilot       TINYINT UNSIGNED,
    IN _FreeUntil   DATE,                -- NULL = no free days of its own
    IN _Period      VARCHAR(5),          -- month | year, from the next period on
    IN _AgreedCents INT UNSIGNED,        -- a month for everything; NULL = the price list
    IN _Note        VARCHAR(500)
)
MyProc:BEGIN
    -- OUR STAFF SET WHAT A CLUB AGREED TO (task 84, PLAN §4.29; behind the step-up, audited 'subscription.save'): the plan, the add-on, the pilot's
    -- year, the free days, monthly or yearly, its own price. It holds at once; what is paid stays paid.
    -- A PILOT ALWAYS HAS AN END: FreeUntil, at most a year from today (117406).
    -- Codes: 115203 | 117001 | 117402 no such plan | 117406 | 117003 the club is closed. Sets: AdminSubscriptionOut's.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT (SELECT c.`Status` FROM `Clubs` c WHERE c.`ClubID` = _ClubID);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminSubscriptionSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode = 0 AND (mystatus IS NULL OR mystatus = 'requested') THEN
        SET mycode = 117001;
    ELSEIF mycode = 0 AND mystatus = 'closed' THEN
        SET mycode = 117003;
    ELSEIF mycode = 0 AND NOT EXISTS (SELECT 1 FROM `ClubPlans` p WHERE p.`PlanID` = _PlanID) THEN
        SET mycode = 117402;
    ELSEIF mycode = 0 AND IFNULL(_Pilot, 0) = 1 AND (_FreeUntil IS NULL OR _FreeUntil > _Today + INTERVAL 1 YEAR) THEN
        SET mycode = 117406;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    INSERT INTO `ClubSubscriptions` (`ClubID`, `Courts`, `Pilot`, `FreeUntil`, `Period`, `AgreedCents`, `Note`, `StartedAt`, `UpdatedAt`, `UpdatedByUserID`)
        VALUES (_ClubID, IF(_Courts = 1, 1, 0), IF(_Pilot = 1, 1, 0), _FreeUntil, IF(_Period = 'year', 'year', 'month'), _AgreedCents,
                LEFT(TRIM(IFNULL(_Note, '')), 500), NOW(), NOW(), _AdminUserID)
        ON DUPLICATE KEY UPDATE `Courts` = VALUES(`Courts`), `Pilot` = VALUES(`Pilot`), `FreeUntil` = VALUES(`FreeUntil`), `Period` = VALUES(`Period`),
            `AgreedCents` = VALUES(`AgreedCents`), `Note` = VALUES(`Note`), `UpdatedAt` = NOW(), `UpdatedByUserID` = _AdminUserID;
    UPDATE `Clubs` SET `PlanID` = _PlanID WHERE `ClubID` = _ClubID;
    COMMIT;
    CALL `AdminSubscriptionOut`(_ClubID, _Today);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
