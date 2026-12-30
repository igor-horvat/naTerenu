USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderChallengeAnswer`;
DELIMITER $$
CREATE PROCEDURE `LadderChallengeAnswer`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED,
    IN _Accept       TINYINT UNSIGNED,  -- 1 Prihvaćam | 0 Odbijam
    IN _Times        JSON               -- Prihvaćam: 1-3 proposed times, Zagreb's wall clock ["2027-01-09 10:00", ...]
)
MyProc:BEGIN
    -- THE ANSWER TO A CHALLENGE (PLAN §4.20 step 3; task 73): the challenged side's adult (own, a FULL guardian; 118116 for anybody
    -- else, a 403) while it is open (118117). PRIHVAĆAM with one to three proposed times (118118: later than now, on or before the
    -- last day to play = today + PlayDays, no two the same; ladderRules.ts timesRefusal): 'accepted', PlayBy set. ODBIJAM: 'declined',
    -- and it counts as the ladder's Unanswered rule -- 'loss': the challenger takes the place (LadderPlaceSet 'declined', under the
    -- ladder's row lock), 'nothing': no move. The challenger's side is told ('ladder_answered', pushed). The club active, the feature on.
    -- Codes: 117003 | 117004 | 117009 | 118035-118037 | 118116 | 118117 | 118118.
    -- Sets: challenge { ChallengeID, LadderID, ClubID, Status, PlayBy, Moved }, alerts.
    DECLARE myclub, myladder, mychallenger, mychallenged, mymember, mymemberclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE myrule VARCHAR(10) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE myplaydays, myn, mybad INT DEFAULT 0;
    DECLARE mynow DATETIME;
    DECLARE myplayby DATE DEFAULT NULL;
    DECLARE myt1, myt2, myt3 DATETIME DEFAULT NULL;
    DECLARE myposa, myposb INT DEFAULT NULL;
    DECLARE mynamea, mynameb VARCHAR(101) DEFAULT '';
    DECLARE mymoved TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE mytimeshr, mytimesen VARCHAR(160) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderChallengeAnswer: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    SELECT c.`LadderID`, c.`ChallengerID`, c.`ChallengedID` INTO myladder, mychallenger, mychallenged
        FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    SELECT IFNULL(p.`MemberID`, 0) INTO mymember FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenged;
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
    CALL `ClubFeatureCheck`(myclub, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT l.`PlayDays`, l.`Unanswered`, l.`Name` INTO myplaydays, myrule, myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder;
    SET myplayby = DATE(mynow) + INTERVAL myplaydays DAY;
    IF IFNULL(_Accept, 0) = 1 THEN
        IF _Times IS NULL OR JSON_TYPE(_Times) <> 'ARRAY' THEN
            SELECT 118118 AS exit_code; LEAVE MyProc;
        END IF;
        SET myn = JSON_LENGTH(_Times);
        SELECT COUNT(*) INTO mybad FROM JSON_TABLE(_Times, '$[*]' COLUMNS (`t` VARCHAR(20) PATH '$' NULL ON ERROR)) j
            WHERE j.`t` IS NULL OR j.`t` NOT REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T][0-9]{2}:[0-9]{2}';
        IF myn < 1 OR myn > 3 OR mybad > 0 THEN
            SELECT 118118 AS exit_code; LEAVE MyProc;
        END IF;
        SET myt1 = STR_TO_DATE(LEFT(REPLACE(JSON_UNQUOTE(JSON_EXTRACT(_Times, '$[0]')), 'T', ' '), 16), '%Y-%m-%d %H:%i');
        SET myt2 = IF(myn >= 2, STR_TO_DATE(LEFT(REPLACE(JSON_UNQUOTE(JSON_EXTRACT(_Times, '$[1]')), 'T', ' '), 16), '%Y-%m-%d %H:%i'), NULL);
        SET myt3 = IF(myn >= 3, STR_TO_DATE(LEFT(REPLACE(JSON_UNQUOTE(JSON_EXTRACT(_Times, '$[2]')), 'T', ' '), 16), '%Y-%m-%d %H:%i'), NULL);
        IF myt1 IS NULL OR myt1 <= mynow OR DATE(myt1) > myplayby
           OR (myn >= 2 AND (myt2 IS NULL OR myt2 <= mynow OR DATE(myt2) > myplayby OR myt2 = myt1))
           OR (myn >= 3 AND (myt3 IS NULL OR myt3 <= mynow OR DATE(myt3) > myplayby OR myt3 = myt1 OR myt3 = myt2)) THEN
            SELECT 118118 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT l.`LadderID` INTO mylock FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
    SELECT c.`Status` INTO mystatus FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID FOR UPDATE;
    IF mystatus <> 'open' THEN
        ROLLBACK;
        SELECT 118117 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT p.`Name`, p.`Position` INTO mynamea, myposa FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenger;
    SELECT p.`Name`, p.`Position` INTO mynameb, myposb FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mychallenged;
    IF IFNULL(_Accept, 0) = 1 THEN
        UPDATE `LadderChallenges` SET `Status` = 'accepted', `PlayBy` = myplayby, `Time1Local` = myt1, `Time2Local` = myt2, `Time3Local` = myt3,
                `PickedTime` = IF(myn = 1, 1, NULL), `AnsweredAt` = UTC_TIMESTAMP(), `AnsweredByUserID` = _UserID, `AnsweredByName` = IFNULL(mybyname, '')
            WHERE `ChallengeID` = _ChallengeID;
        SET mytimeshr = CONCAT_WS(', ',
            CONCAT(ELT(WEEKDAY(myt1) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ', DATE_FORMAT(myt1, '%e.%c. %H:%i')),
            IF(myt2 IS NULL, NULL, CONCAT(ELT(WEEKDAY(myt2) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ', DATE_FORMAT(myt2, '%e.%c. %H:%i'))),
            IF(myt3 IS NULL, NULL, CONCAT(ELT(WEEKDAY(myt3) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ', DATE_FORMAT(myt3, '%e.%c. %H:%i'))));
        SET mytimesen = CONCAT_WS(', ',
            CONCAT(ELT(WEEKDAY(myt1) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ', DATE_FORMAT(myt1, '%e/%c %H:%i')),
            IF(myt2 IS NULL, NULL, CONCAT(ELT(WEEKDAY(myt2) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ', DATE_FORMAT(myt2, '%e/%c %H:%i'))),
            IF(myt3 IS NULL, NULL, CONCAT(ELT(WEEKDAY(myt3) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ', DATE_FORMAT(myt3, '%e/%c %H:%i'))));
        SET myhr = LEFT(CONCAT('Izazov prihvaćen (', myladdername, '): ', mynameb, ' predlaže ', mytimeshr, '. Igra se do ', DATE_FORMAT(myplayby, '%e.%c.'), '.'), 255);
        SET myen = LEFT(CONCAT('Challenge accepted (', myladdername, '): ', mynameb, ' proposes ', mytimesen, '. Play by ', DATE_FORMAT(myplayby, '%e/%c'), '.'), 255);
    ELSE
        IF myrule = 'loss' AND myposa IS NOT NULL AND myposb IS NOT NULL AND myposa > myposb THEN
            CALL `LadderPlaceSet`(myladder, mychallenger, myposb, 'declined', _ChallengeID, NULL, '', '');
            SET mymoved = 1;
        END IF;
        UPDATE `LadderChallenges` SET `Status` = 'declined', `Live` = 0, `Outcome` = IF(myrule = 'loss', 'challenger', ''), `Moved` = mymoved,
                `AnsweredAt` = UTC_TIMESTAMP(), `AnsweredByUserID` = _UserID, `AnsweredByName` = IFNULL(mybyname, ''), `ClosedAt` = UTC_TIMESTAMP()
            WHERE `ChallengeID` = _ChallengeID;
        SET myhr = LEFT(CONCAT('Izazov odbijen (', myladdername, '): ', mynameb, '. ',
                   IF(mymoved = 1, CONCAT(mynamea, ' je sada ', myposb, '. na rang-listi.'), 'Rang-lista se ne mijenja.')), 255);
        SET myen = LEFT(CONCAT('Challenge declined (', myladdername, '): ', mynameb, '. ',
                   IF(mymoved = 1, CONCAT(mynamea, ' is now number ', myposb, ' on the ladder.'), 'The ladder does not change.')), 255);
    END IF;
    CALL `LadderTellFill`(_ChallengeID);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'ladder_answered', _ChallengeID, IF(t.`LangID` = 5, myhr, myen)
        FROM `tmpLadderTell` t WHERE t.`Side` = 1 AND t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'challenge' AS _set, c.`ChallengeID`, c.`LadderID`, myclub AS `ClubID`, c.`Status`, c.`PlayBy`, c.`Moved`
        FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_answered' AND n.`RefID` = _ChallengeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
