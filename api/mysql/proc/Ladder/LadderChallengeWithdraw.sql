USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderChallengeWithdraw`;
DELIMITER $$
CREATE PROCEDURE `LadderChallengeWithdraw`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED
)
MyProc:BEGIN
    -- THE CHALLENGER WITHDRAWS (PLAN §4.20 step 3; task 73): the challenger side's adult (own, FULL; 118116), only while it is open --
    -- not yet answered (118117). 'withdrawn', no move, no result. The challenged side is told ('ladder_answered').
    -- Codes: 117003 | 117004 | 118116 | 118117.
    -- Sets: challenge { ChallengeID, ClubID, Status }, alerts.
    DECLARE myclub, myladder, mychallenger, mymember, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT c.`LadderID`, c.`ChallengerID` INTO myladder, mychallenger FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    SELECT IFNULL(p.`MemberID`, 0), p.`Name` INTO mymember, myname FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenger;
    IF mymember > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
    END IF;
    IF myclub = 0 OR mysee = 0 OR mylevel NOT IN ('own', 'full') OR mymemberclub <> myclub THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: a challenge may always be taken back
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT l.`Name` INTO myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder;
    START TRANSACTION;
    SELECT c.`Status` INTO mystatus FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID FOR UPDATE;
    IF mystatus <> 'open' THEN
        ROLLBACK;
        SELECT 118117 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `LadderChallenges` SET `Status` = 'withdrawn', `Live` = 0, `ClosedAt` = UTC_TIMESTAMP() WHERE `ChallengeID` = _ChallengeID;
    CALL `LadderTellFill`(_ChallengeID);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'ladder_answered', _ChallengeID,
               IF(t.`LangID` = 5, LEFT(CONCAT('Izazov povučen (', myladdername, '): ', myname, '.'), 255),
                  LEFT(CONCAT('Challenge withdrawn (', myladdername, '): ', myname, '.'), 255))
        FROM `tmpLadderTell` t WHERE t.`Side` = 2 AND t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'challenge' AS _set, _ChallengeID AS `ChallengeID`, myclub AS `ClubID`, 'withdrawn' AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_answered' AND n.`RefID` = _ChallengeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
