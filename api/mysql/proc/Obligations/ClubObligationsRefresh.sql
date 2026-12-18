USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubObligationsRefresh`;
DELIMITER $$
CREATE PROCEDURE `ClubObligationsRefresh`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- "OSVJEŽITE" (task 25): the board runs today's ObligationsFill for its club now -- the same idempotent step the daily job runs
    -- (a change of the club's address shows its two register duties at once, not tomorrow). The board only (117991); a club that is
    -- not ACTIVE gets nothing (Active 0: obligations are followed once the club works -- PLAN §5.11, no step in setup).
    -- Codes: 117001 | 117991 | 117996 (SQL). Sets: result { Active, Opened, Resolved }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myopened, myresolved INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubObligationsRefresh: ', IFNULL(@myerr, '')), 100));
        SELECT 117996 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        SELECT 117991 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'active' THEN
        START TRANSACTION;
        CALL `ObligationsFill`(_ClubID, NULL, myopened, myresolved);
        COMMIT;
    END IF;
    SELECT 'result' AS _set, IF(mystatus = 'active', 1, 0) AS `Active`, myopened AS `Opened`, myresolved AS `Resolved`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
