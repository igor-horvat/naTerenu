USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderLeave`;
DELIMITER $$
CREATE PROCEDURE `LadderLeave`(
    IN _UserID    INT UNSIGNED,
    IN _PlayerID  INT UNSIGNED,         -- LadderPlayers.LadderPlayerID
    IN _Reason    VARCHAR(200)          -- the board's: required (3-200); a player's own: may be empty
)
MyProc:BEGIN
    -- LEAVING A LADDER (PLAN §4.20 step 2; task 73): the player's adult (own, a FULL guardian) any time, or the board (the president,
    -- the secretary) with a reason (118121). Not while the player is in a live challenge (118111: answer, play or withdraw it first).
    -- THE PLAYER GOES OFF (LadderPlaceSet NULL, 'leave'): everyone below up one; the row stays 'left' with the history (moves,
    -- challenges, results). No feature check: what was joined can be left after a switch-off.
    -- Codes: 117003 | 117004 | 118106 | 118109 | 118111 | 118112 not on it | 118121.
    -- Sets: player { LadderPlayerID, LadderID, ClubID, Status }.
    DECLARE myclub, myladder, mymember, mymemberclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE myreason VARCHAR(200) DEFAULT TRIM(IFNULL(_Reason, ''));
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE myown TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderLeave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT p.`LadderID`, IFNULL(p.`MemberID`, 0), p.`Status` INTO myladder, mymember, mystatus
        FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = IFNULL(_PlayerID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mysee = 0 OR mystatus IS NULL THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymember > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
    END IF;
    SET myown = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 1, 0);
    IF myown = 0 AND myboard = 0 THEN
        SELECT 118106 AS exit_code; LEAVE MyProc;
    END IF;
    IF myown = 0 AND CHAR_LENGTH(myreason) < 3 THEN
        SELECT 118121 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: a player may always leave
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'active' THEN
        SELECT 118112 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT l.`LadderID` INTO mylock FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
    IF EXISTS (SELECT 1 FROM `LadderChallenges` c WHERE c.`Live` = 1 AND (c.`ChallengerID` = _PlayerID OR c.`ChallengedID` = _PlayerID)) THEN
        ROLLBACK;
        SELECT 118111 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LadderPlaceSet`(myladder, _PlayerID, NULL, 'leave', NULL, IF(myown = 1, NULL, _UserID), IF(myown = 1, '', IFNULL(mybyname, '')), myreason);
    UPDATE `LadderPlayers` SET `Status` = 'left', `LeftAt` = UTC_TIMESTAMP(), `LeftByUserID` = _UserID, `LeftByName` = IFNULL(mybyname, ''),
            `LeftReason` = myreason
        WHERE `LadderPlayerID` = _PlayerID;
    COMMIT;
    SELECT 'player' AS _set, _PlayerID AS `LadderPlayerID`, myladder AS `LadderID`, myclub AS `ClubID`, 'left' AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
