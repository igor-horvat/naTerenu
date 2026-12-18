USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCloseWithdraw`;
DELIMITER $$
CREATE PROCEDURE `ClubCloseWithdraw`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- The president takes the closing request back before our admin confirmed it (task 26). The closing export stays (a copy the
    -- board may still download until it expires).
    -- Codes: 117001 | 118011 | 118014 nothing waits | 118019.  Set: closure { ClosureID, Status }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET myid = 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCloseWithdraw: ', IFNULL(@myerr, '')), 100));
        SELECT 118019 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 OR mystatus = 'requested' THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 118011 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT k.`ClosureID` INTO myid FROM `ClubClosures` k WHERE k.`ClubID` = _ClubID AND k.`Status` = 'asked' LIMIT 1 FOR UPDATE;
    IF IFNULL(myid, 0) = 0 THEN
        ROLLBACK;
        SELECT 118014 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `ClubClosures` SET `Status` = 'withdrawn', `WithdrawnByUserID` = _UserID, `WithdrawnAt` = NOW() WHERE `ClosureID` = myid;
    COMMIT;
    SELECT 'closure' AS _set, myid AS `ClosureID`, 'withdrawn' AS `Status`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
