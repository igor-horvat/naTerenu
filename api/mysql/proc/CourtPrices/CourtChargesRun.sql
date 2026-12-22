USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtChargesRun`;
DELIMITER $$
CREATE PROCEDURE `CourtChargesRun`(
    IN  _ClubID   INT UNSIGNED,
    IN  _Before   DATE,              -- the bookings that started before this day (the first of this month: the months that are over)
    IN  _ByUserID INT UNSIGNED,      -- NULL = the daily step
    IN  _ByName   VARCHAR(101),
    OUT _Charges  INT UNSIGNED,
    OUT _Cents    BIGINT UNSIGNED,
    OUT _Slips    INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 step 12): THE MONTH'S COURT CHARGES, inside the caller's transaction under its lock of the club's
    -- row (ClubCourtChargesRun, CourtChargesDaily). Every priced booking of a member that owes something (BillCents > 0: booked and
    -- played, cancelled late by the club's rule, a no-show) and has no charge yet, of a month that is over, is summed PER MEMBER AND
    -- MONTH into ONE charge -- 'Tereni, studeni 2026: 6 h', P3 9000 (CourtPlanNoNext), due in the club's days -- and points at it
    -- (Bookings.ChargeID). IDEMPOTENT: a booking with a charge is never summed again, so a second run adds nothing. It takes whatever
    -- is left uncharged whatever the billing is now (a club that moved from monthly to per booking still bills its old month). No
    -- price, no charge: a free hour is not in the sum. Selects nothing.
    DECLARE myn, mymax, mymember, mycents, myminutes, mycharge, myslips INT UNSIGNED DEFAULT 0;
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshow, mystop INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(80) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Charges = 0, _Cents = 0, _Slips = 0;
    CALL `CourtPriceSettingsRead`(_ClubID, mybilling, mydue, mylaterule, mynoshow, mystop);
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtRun`;
    CREATE TEMPORARY TABLE `tmpCourtRun` (
        `N`         int UNSIGNED NOT NULL AUTO_INCREMENT,
        `MemberID`  int UNSIGNED NOT NULL,
        `Period`    char(6) NOT NULL,
        `Cents`     int UNSIGNED NOT NULL,
        `Minutes`   int UNSIGNED NOT NULL,
        PRIMARY KEY (`N`)
    ) ENGINE=MEMORY;
    INSERT INTO `tmpCourtRun` (`MemberID`, `Period`, `Cents`, `Minutes`)
        SELECT b.`ForMemberID`, DATE_FORMAT(b.`StartLocal`, '%Y%m'), CAST(SUM(b.`BillCents`) AS UNSIGNED),
               CAST(SUM(TIMESTAMPDIFF(MINUTE, b.`StartLocal`, b.`EndLocal`)) AS UNSIGNED)
        FROM `Bookings` b
        WHERE b.`ClubID` = _ClubID AND b.`ChargeID` IS NULL AND b.`Priced` = 1 AND b.`BillCents` > 0 AND b.`ForMemberID` IS NOT NULL
          AND b.`StartLocal` < _Before
        GROUP BY b.`ForMemberID`, DATE_FORMAT(b.`StartLocal`, '%Y%m')
        ORDER BY DATE_FORMAT(b.`StartLocal`, '%Y%m'), b.`ForMemberID`;
    SELECT IFNULL(MAX(t.`N`), 0) INTO mymax FROM `tmpCourtRun` t;
    SET myn = 1;
    WHILE myn <= mymax DO
        SELECT t.`MemberID`, t.`Period`, t.`Cents`, t.`Minutes` INTO mymember, myperiod, mycents, myminutes FROM `tmpCourtRun` t WHERE t.`N` = myn;
        -- the name: courtPriceRules.ts monthlyChargeName
        SET myname = LEFT(CONCAT('Tereni, ', ELT(CAST(SUBSTRING(myperiod, 5, 2) AS UNSIGNED), 'siječanj', 'veljača', 'ožujak', 'travanj', 'svibanj',
                    'lipanj', 'srpanj', 'kolovoz', 'rujan', 'listopad', 'studeni', 'prosinac'), ' ', LEFT(myperiod, 4), ': ',
                    REPLACE(TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM CAST(ROUND(myminutes / 60, 2) AS CHAR))), '.', ','), ' h'), 80);
        SET mycharge = 0, myslips = 0;
        CALL `CourtChargeMake`(mymember, myperiod, 1, myname, mycents, mydue, _ByUserID, _ByName, mycharge, myslips);
        IF mycharge > 0 THEN
            UPDATE `Bookings` b SET b.`ChargeID` = mycharge
                WHERE b.`ClubID` = _ClubID AND b.`ChargeID` IS NULL AND b.`Priced` = 1 AND b.`BillCents` > 0 AND b.`ForMemberID` = mymember
                  AND b.`StartLocal` < _Before AND DATE_FORMAT(b.`StartLocal`, '%Y%m') = myperiod;
            SET _Charges = _Charges + 1, _Cents = _Cents + mycents, _Slips = _Slips + myslips;
        END IF;
        SET myn = myn + 1;
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtRun`;
END $$

DELIMITER ;
