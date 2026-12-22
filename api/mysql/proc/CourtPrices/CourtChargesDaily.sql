USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtChargesDaily`;
DELIMITER $$
CREATE PROCEDURE `CourtChargesDaily`(
    IN _Day DATE                     -- the job's day, Zagreb's
)
MyProc:BEGIN
    -- THE MONTH'S COURT CHARGES AS A PART OF THE DAILY CHARGE RUN (PLAN §4.18 step 12; task 71; chargeRun.worker.ts, after
    -- ChargeRunsDaily): for every ACTIVE club with the feature 'courtPrices' on, FROM THE CLUB'S DAY ON (Clubs.ChargeRunDay, as its
    -- fees), every priced booking of a member that owes something and has no charge yet, of a month that is over (it started before
    -- the first of _Day's month), is summed per member and month into one charge (CourtChargesRun). IDEMPOTENT: a charged booking
    -- is never summed again, so the step may run every day. Whatever the club's billing now: per booking, a booking's charge is made
    -- when it is booked, so only what could not be (and a club that moved from monthly) is left here. A CLUB IN `setup` IS SKIPPED,
    -- as its fees (it takes no bookings either). Each club is its own transaction under the lock of its row; one club's error does
    -- not stop the others. The slips it makes are mailed by the slips' worker (the caller kicks it).
    -- Sets: summary { Clubs, Charges, Cents, Slips, Failed }, clubs [{ ClubID, Charges, Cents }].
    DECLARE myn, mymax, myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mycharges, myslips INT UNSIGNED DEFAULT 0;
    DECLARE mycents BIGINT UNSIGNED DEFAULT 0;
    DECLARE myclubs, mytotalcharges, mytotalslips, myfailed INT UNSIGNED DEFAULT 0;
    DECLARE mytotalcents BIGINT UNSIGNED DEFAULT 0;
    DECLARE myerror TINYINT DEFAULT 0;
    DECLARE myfirst DATE DEFAULT (IFNULL(_Day, CURDATE()) - INTERVAL (DAY(IFNULL(_Day, CURDATE())) - 1) DAY);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        SET myerror = 1;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('CourtChargesDaily: ', IFNULL(@myerr, '')), 100));
    END;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtDailyClubs`;
    CREATE TEMPORARY TABLE `tmpCourtDailyClubs` (
        `N`      int UNSIGNED NOT NULL AUTO_INCREMENT,
        `ClubID` int UNSIGNED NOT NULL,
        PRIMARY KEY (`N`)
    ) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtDailyDone`;
    CREATE TEMPORARY TABLE `tmpCourtDailyDone` (`ClubID` INT UNSIGNED NOT NULL, `Charges` INT UNSIGNED NOT NULL, `Cents` BIGINT UNSIGNED NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpCourtDailyClubs` (`ClubID`)
        SELECT c.`ClubID` FROM `Clubs` c
        WHERE c.`Status` = 'active' AND DAY(_Day) >= c.`ChargeRunDay`
          AND EXISTS (SELECT 1 FROM `Bookings` b WHERE b.`ClubID` = c.`ClubID` AND b.`ChargeID` IS NULL AND b.`Priced` = 1
                      AND b.`BillCents` > 0 AND b.`ForMemberID` IS NOT NULL AND b.`StartLocal` < myfirst)
        ORDER BY c.`ClubID`;
    SELECT IFNULL(MAX(t.`N`), 0) INTO mymax FROM `tmpCourtDailyClubs` t;
    SET myn = 1;
    WHILE myn <= mymax DO
        SELECT t.`ClubID` INTO myclub FROM `tmpCourtDailyClubs` t WHERE t.`N` = myn;
        SET mycode = 0;
        CALL `ClubFeatureCheck`(myclub, 'courtPrices', mycode);
        IF mycode = 0 THEN
            SET myclubs = myclubs + 1, myerror = 0, mycharges = 0, mycents = 0, myslips = 0;
            START TRANSACTION;
            SELECT c.`ClubID` INTO mylock FROM `Clubs` c WHERE c.`ClubID` = myclub FOR UPDATE;
            CALL `CourtChargesRun`(myclub, myfirst, NULL, '', mycharges, mycents, myslips);
            IF myerror = 0 THEN
                COMMIT;
                IF mycharges > 0 THEN
                    INSERT INTO `tmpCourtDailyDone` (`ClubID`, `Charges`, `Cents`) VALUES (myclub, mycharges, mycents);
                    SET mytotalcharges = mytotalcharges + mycharges, mytotalcents = mytotalcents + mycents, mytotalslips = mytotalslips + myslips;
                END IF;
            ELSE
                SET myfailed = myfailed + 1;
            END IF;
        END IF;
        SET myn = myn + 1;
    END WHILE;
    SELECT 'summary' AS _set, myclubs AS `Clubs`, mytotalcharges AS `Charges`, mytotalcents AS `Cents`, mytotalslips AS `Slips`, myfailed AS `Failed`;
    SELECT 'clubs' AS _set, t.`ClubID`, t.`Charges`, t.`Cents` FROM `tmpCourtDailyDone` t ORDER BY t.`ClubID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtDailyClubs`;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtDailyDone`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
