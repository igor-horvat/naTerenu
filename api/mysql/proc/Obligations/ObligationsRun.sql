USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ObligationsRun`;
DELIMITER $$
CREATE PROCEDURE `ObligationsRun`(
    IN _Day    DATE,                -- the job's day (Zagreb)
    IN _ClubID INT UNSIGNED         -- 0 = every active club (the daily step); one club = a test's run "as of" a day in SQL
)
MyProc:BEGIN
    -- THE DAILY STEP `obligations` (PLAN §4.16, §5.11 "one daily job with a lock, in steps ... obligations"; task 25): for every
    -- ACTIVE club (nothing in requested / setup / paused / closed), ObligationsFill as of the day, ONE TRANSACTION PER CLUB.
    -- IDEMPOTENT: a second run of the same day raises and resolves nothing. Sends nothing (the lists, Danas and Pregled show them).
    -- Codes: 117996 (SQL). Sets: summary { Clubs, Opened, Resolved }.
    DECLARE myday DATE DEFAULT IFNULL(_Day, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mydone TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclubs, myopened, myresolved, myo, myr INT DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT c.`ClubID` FROM `Clubs` c WHERE c.`Status` = 'active' AND (IFNULL(_ClubID, 0) = 0 OR c.`ClubID` = _ClubID)
        ORDER BY c.`ClubID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ObligationsRun: ', IFNULL(@myerr, '')), 100));
        SELECT 117996 AS exit_code;
    END;
    DROP TEMPORARY TABLE IF EXISTS `tmpObClubs`;
    CREATE TEMPORARY TABLE `tmpObClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    OPEN mycur;
    myloop: LOOP
        SET mydone = 0;
        FETCH mycur INTO myclub;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        INSERT IGNORE INTO `tmpObClubs` (`ClubID`) VALUES (myclub);
    END LOOP;
    CLOSE mycur;
    -- club by club, each in its own transaction (the cursor is closed first: a fill's own reads never end the loop)
    myrun: LOOP
        SET myclub = IFNULL((SELECT MIN(t.`ClubID`) FROM `tmpObClubs` t), 0);
        IF myclub = 0 THEN
            LEAVE myrun;
        END IF;
        DELETE FROM `tmpObClubs` WHERE `ClubID` = myclub;
        START TRANSACTION;
        CALL `ObligationsFill`(myclub, myday, myo, myr);
        COMMIT;
        SET myclubs = myclubs + 1, myopened = myopened + IFNULL(myo, 0), myresolved = myresolved + IFNULL(myr, 0);
    END LOOP;
    DROP TEMPORARY TABLE IF EXISTS `tmpObClubs`;
    SELECT 'summary' AS _set, myclubs AS `Clubs`, myopened AS `Opened`, myresolved AS `Resolved`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
