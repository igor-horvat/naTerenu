USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtBlockRemove`;
DELIMITER $$
CREATE PROCEDURE `CourtBlockRemove`(
    IN _UserID  INT UNSIGNED,
    IN _BlockID INT UNSIGNED
)
MyProc:BEGIN
    -- REMOVE THE BOARD'S BLOCK (PLAN §4.18 step 3; task 70): the president, the treasurer or the secretary of its club. Kept
    -- with who removed it and when (RemovedAt); its time is free again. Task 74: A TOURNAMENT MATCH'S BLOCK is not removed here
    -- (118146): the match is moved or taken off the order of play (TournamentMatchSchedule), and its block goes with it.
    -- Codes: 118071 no such block of a club of yours | 117002 | 117003 | 117004 | 118146.
    -- Sets: block { BlockID, ClubID }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mymatch INT UNSIGNED DEFAULT NULL;
    SELECT b.`ClubID`, b.`TournamentMatchID` INTO myclub, mymatch FROM `CourtBlocks` b WHERE b.`BlockID` = IFNULL(_BlockID, 0) AND b.`RemovedAt` IS NULL LIMIT 1;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myclub = 0 OR myfound = 0 OR myrole = 0 THEN
        SELECT 118071 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mymatch IS NOT NULL THEN
        SELECT 118146 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `CourtBlocks` SET `RemovedAt` = UTC_TIMESTAMP(), `RemovedByUserID` = _UserID WHERE `BlockID` = _BlockID AND `RemovedAt` IS NULL;
    SELECT 'block' AS _set, _BlockID AS `BlockID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
