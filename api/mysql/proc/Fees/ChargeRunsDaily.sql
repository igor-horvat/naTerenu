USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChargeRunsDaily`;
DELIMITER $$
CREATE PROCEDURE `ChargeRunsDaily`(
    IN _Day DATE                     -- the job's day, Zagreb's
)
MyProc:BEGIN
    -- THE CHARGE RUN AS A STEP OF THE DAILY JOB (PLAN §4.3 step 3, §5.11; task 12): for every
    -- ACTIVE club with an active fee plan, FROM THE CLUB'S DAY ON (Clubs.ChargeRunDay, 1..28), the
    -- period is drafted once:
    --   the club's day is up to the 15th   the period is THIS month   (day 1: on 1 March, March)
    --   the club's day is after the 15th   the period is NEXT month   (day 25: on 25 Feb, March)
    -- (runPeriodFor() in fees/feeRules.ts is the same rule.) A period that already has a run --
    -- a draft or an issued one -- is left alone, so the step is idempotent and a treasurer's
    -- draft is never rewritten under them. With "issue automatically" (Clubs.AutoIssueCharges)
    -- the draft is issued at once, in nobody's name. A CLUB IN `setup` IS SKIPPED (PLAN §5.11):
    -- its treasurer drafts and issues by hand. Each club is its own transaction; one club's
    -- error does not stop the others. Nothing is sent here (task 13).
    -- Sets: summary { Clubs, Drafted, Issued, Charges, Failed }, clubs [{ ClubID, RunID, Issued }].
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE myclub, myrun, mylines, myissued INT UNSIGNED DEFAULT 0;
    DECLARE myauto TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrunday INT UNSIGNED DEFAULT 1;
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE mytotal BIGINT UNSIGNED DEFAULT 0;
    DECLARE myclubs, mydrafted, myissuedruns, mycharges, myfailed INT UNSIGNED DEFAULT 0;
    DECLARE myerror TINYINT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT c.`ClubID`, c.`ChargeRunDay`, c.`AutoIssueCharges`
        FROM `Clubs` c
        WHERE c.`Status` = 'active' AND DAY(_Day) >= c.`ChargeRunDay`
          AND EXISTS (SELECT 1 FROM `FeePlans` p WHERE p.`ClubID` = c.`ClubID` AND p.`Active` = 1)
        ORDER BY c.`ClubID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        SET myerror = 1;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ChargeRunsDaily: ', IFNULL(@myerr, '')), 100));
    END;
    DROP TEMPORARY TABLE IF EXISTS tmp_fee_daily;
    CREATE TEMPORARY TABLE tmp_fee_daily (`ClubID` INT UNSIGNED NOT NULL, `RunID` INT UNSIGNED NOT NULL, `Issued` INT UNSIGNED NOT NULL) ENGINE=MEMORY;
    OPEN mycur;
    clubs: LOOP
        FETCH mycur INTO myclub, myrunday, myauto;
        IF mydone = 1 THEN
            LEAVE clubs;
        END IF;
        SET myperiod = DATE_FORMAT(IF(myrunday <= 15, _Day, _Day + INTERVAL 1 MONTH), '%Y%m');
        IF NOT EXISTS (SELECT 1 FROM `ChargeRuns` r WHERE r.`ClubID` = myclub AND r.`Period` = myperiod) THEN
            SET myclubs = myclubs + 1, myerror = 0, myrun = 0, mylines = 0, myissued = 0, mytotal = 0;
            START TRANSACTION;
            CALL `ChargeRunDraftDo`(myclub, myperiod, NULL, '', myrun, mylines);
            IF myerror = 0 AND myrun > 0 AND myauto = 1 THEN
                CALL `ChargeRunIssueDo`(myrun, NULL, '', 1, myissued, mytotal);
            END IF;
            IF myerror = 0 THEN
                COMMIT;
                IF myrun > 0 THEN
                    SET mydrafted = mydrafted + 1;
                    INSERT INTO tmp_fee_daily (`ClubID`, `RunID`, `Issued`) VALUES (myclub, myrun, myissued);
                    IF myauto = 1 THEN
                        SET myissuedruns = myissuedruns + 1, mycharges = mycharges + myissued;
                    END IF;
                END IF;
            ELSE
                SET myfailed = myfailed + 1;
            END IF;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    SELECT 'summary' AS _set, myclubs AS `Clubs`, mydrafted AS `Drafted`, myissuedruns AS `Issued`, mycharges AS `Charges`, myfailed AS `Failed`;
    SELECT 'clubs' AS _set, t.`ClubID`, t.`RunID`, t.`Issued` FROM tmp_fee_daily t ORDER BY t.`ClubID`;
    DROP TEMPORARY TABLE IF EXISTS tmp_fee_daily;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
