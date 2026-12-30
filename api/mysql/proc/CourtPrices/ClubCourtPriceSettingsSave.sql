USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtPriceSettingsSave`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtPriceSettingsSave`(
    IN _UserID           INT UNSIGNED,
    IN _ClubID           INT UNSIGNED,
    IN _Billing          VARCHAR(10),       -- 'booking' a charge per booking | 'monthly' the month's bookings in one charge
    IN _DueDays          SMALLINT UNSIGNED, -- a court charge is due this many days after it is made (0..90)
    IN _LateCancel       VARCHAR(10),       -- a booking the staff cancel inside the cancel window: 'none' | 'half' | 'all' of its price
    IN _NoShowCents      INT UNSIGNED,      -- a no-show's fee on top of the price (0 = none)
    IN _StopOverdueCents INT UNSIGNED       -- no new booking while the member's overdue charges are above this (0 = off)
)
MyProc:BEGIN
    -- HOW THE CLUB BILLS ITS COURTS (PLAN §4.18 steps 12-15; task 71): the president or the treasurer, the feature 'courtPrices' on.
    -- A change counts from now: a booking already charged keeps its charge, the month's run takes whatever is left uncharged
    -- (CourtChargesRun). courtPriceRules.ts settingsRefusal is the twin of the checks.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118079 the settings.
    -- Sets: settings { Billing, DueDays, LateCancel, NoShowCents, StopOverdueCents }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Billing, '') NOT IN ('booking', 'monthly') OR IFNULL(_LateCancel, '') NOT IN ('none', 'half', 'all')
       OR _DueDays IS NULL OR _DueDays > 90 OR IFNULL(_NoShowCents, 0) > 100000 OR IFNULL(_StopOverdueCents, 0) > 10000000 THEN
        SELECT 118079 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `CourtPriceSettings` (`ClubID`, `Billing`, `DueDays`, `LateCancel`, `NoShowCents`, `StopOverdueCents`)
        VALUES (_ClubID, _Billing, _DueDays, _LateCancel, IFNULL(_NoShowCents, 0), IFNULL(_StopOverdueCents, 0))
        ON DUPLICATE KEY UPDATE `Billing` = VALUES(`Billing`), `DueDays` = VALUES(`DueDays`), `LateCancel` = VALUES(`LateCancel`),
            `NoShowCents` = VALUES(`NoShowCents`), `StopOverdueCents` = VALUES(`StopOverdueCents`);
    SELECT 'settings' AS _set, _Billing AS `Billing`, _DueDays AS `DueDays`, _LateCancel AS `LateCancel`,
            IFNULL(_NoShowCents, 0) AS `NoShowCents`, IFNULL(_StopOverdueCents, 0) AS `StopOverdueCents`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
