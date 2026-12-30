USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderChallengePick`;
DELIMITER $$
CREATE PROCEDURE `LadderChallengePick`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED,
    IN _Pick         TINYINT UNSIGNED   -- 1..3: which of the challenged's times
)
MyProc:BEGIN
    -- THE CHALLENGER PICKS ONE OF THE PROPOSED TIMES (PLAN §4.20 step 3; task 73): the challenger side's adult (own, FULL; 118116),
    -- an accepted challenge (118117) with that time proposed and still ahead (118118). Again = another pick. The challenged side is
    -- told ('ladder_answered'). The times are fields: nothing else is exchanged between the players.
    -- Codes: 117003 | 117004 | 117009 | 118116 | 118117 | 118118.
    -- Sets: challenge { ChallengeID, ClubID, PickedTime, PickedLocal }, alerts.
    DECLARE myclub, myladder, mychallenger, mymember, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE myt DATETIME DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT c.`LadderID`, c.`ChallengerID`, c.`Status`,
           CASE IFNULL(_Pick, 0) WHEN 1 THEN c.`Time1Local` WHEN 2 THEN c.`Time2Local` WHEN 3 THEN c.`Time3Local` ELSE NULL END
        INTO myladder, mychallenger, mystatus, myt
        FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    SELECT IFNULL(p.`MemberID`, 0), p.`Name` INTO mymember, myname FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenger;
    IF mymember > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
    END IF;
    IF myclub = 0 OR mysee = 0 OR mylevel NOT IN ('own', 'full') OR mymemberclub <> myclub THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'accepted' THEN
        SELECT 118117 AS exit_code; LEAVE MyProc;
    END IF;
    IF myt IS NULL OR myt <= CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') THEN
        SELECT 118118 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT l.`Name` INTO myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder;
    START TRANSACTION;
    UPDATE `LadderChallenges` SET `PickedTime` = _Pick WHERE `ChallengeID` = _ChallengeID;
    CALL `LadderTellFill`(_ChallengeID);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myhr = LEFT(CONCAT('Termin izazova (', myladdername, '): ', myname, ' bira ', ELT(WEEKDAY(myt) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ',
               DATE_FORMAT(myt, '%e.%c. %H:%i'), '.'), 255);
    SET myen = LEFT(CONCAT('Challenge time (', myladdername, '): ', myname, ' picks ', ELT(WEEKDAY(myt) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ',
               DATE_FORMAT(myt, '%e/%c %H:%i'), '.'), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'ladder_answered', _ChallengeID, IF(t.`LangID` = 5, myhr, myen)
        FROM `tmpLadderTell` t WHERE t.`Side` = 2 AND t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'challenge' AS _set, _ChallengeID AS `ChallengeID`, myclub AS `ClubID`, _Pick AS `PickedTime`, DATE_FORMAT(myt, '%Y-%m-%d %H:%i') AS `PickedLocal`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_answered' AND n.`RefID` = _ChallengeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
