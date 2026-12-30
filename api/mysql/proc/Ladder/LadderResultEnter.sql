USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderResultEnter`;
DELIMITER $$
CREATE PROCEDURE `LadderResultEnter`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED,
    IN _Kind         VARCHAR(10),       -- 'sets' | 'walkover' | 'retired'
    IN _Sets         JSON,              -- [[6,4],[6,3]] FROM THE CHALLENGER'S VIEW (side 1)
    IN _WinnerSide   TINYINT UNSIGNED,  -- a walkover's: 1 the challenger, 2 the challenged
    IN _RetiredSide  TINYINT UNSIGNED   -- 'retired': who gave up
)
MyProc:BEGIN
    -- THE RESULT OF A CHALLENGE (PLAN §4.20 step 4; task 73): Upiši rezultat. WHO: either side's adult (own, a FULL guardian; 118116
    -- for anybody else), or the board (the president, the secretary). An accepted challenge (118117) with no result waiting
    -- (118124). THE FORM IS TENNIS'S (MatchScoreCheck, kept apart from the ladder for task 74: 118119). A SIDE'S ENTRY WAITS FOR THE
    -- OTHER SIDE 48 HOURS ('pending', ConfirmBy; no answer = confirmed by the daily step), and the other side's adults get
    -- 'ladder_result' and a push. THE BOARD'S ENTRY IS CONFIRMED AT ONCE and moves the ladder (LadderResultFinish), both sides told
    -- ('ladder_decided'). The club active, the feature on.
    -- Codes: 117003 | 117004 | 117009 | 118035-118037 | 118116 | 118117 | 118119 | 118124.
    -- Sets: result { ResultID, ChallengeID, ClubID, Status, WinnerSide, ScoreText, ConfirmBy, Moved }, alerts.
    DECLARE myclub, myladder, mylock, myresult INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, mysides, myside, mywinner TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE mynamea, mynameb VARCHAR(101) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderResultEnter: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT c.`LadderID` INTO myladder FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    CALL `LadderSidesOf`(_UserID, _ChallengeID, mysides);
    IF myclub = 0 OR mysee = 0 OR (mysides = 0 AND myboard = 0) THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    -- a player's side (the challenger's first, for a guardian of both); the board only when it acts for neither
    SET myside = IF(mysides & 1, 1, IF(mysides & 2, 2, 0));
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
    CALL `MatchScoreCheck`(_Kind, _Sets, _WinnerSide, _RetiredSide, mywinner, mytext, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT l.`Name` INTO myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder;
    START TRANSACTION;
    SELECT l.`LadderID` INTO mylock FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
    SELECT c.`Status` INTO mystatus FROM `LadderChallenges` c WHERE c.`ChallengeID` = _ChallengeID FOR UPDATE;
    IF mystatus <> 'accepted' THEN
        ROLLBACK;
        SELECT 118117 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `LadderChallenges` c INNER JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
               WHERE c.`ChallengeID` = _ChallengeID AND r.`Status` IN ('pending', 'disputed', 'confirmed')) THEN
        ROLLBACK;
        SELECT 118124 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `MatchResults` (`ClubID`, `Context`, `RefID`, `Kind`, `Sets`, `ScoreText`, `WinnerSide`, `RetiredSide`, `Status`, `EnteredSide`,
            `EnteredByUserID`, `EnteredByName`, `ConfirmBy`, `ConfirmedAt`, `ConfirmedByUserID`, `ConfirmedByName`, `ConfirmedHow`)
        VALUES (myclub, 'ladder', _ChallengeID, _Kind, IF(_Kind = 'walkover', NULL, _Sets), mytext, mywinner, IF(_Kind = 'retired', _RetiredSide, NULL),
            IF(myside = 0, 'confirmed', 'pending'), myside, _UserID, IFNULL(mybyname, ''),
            IF(myside = 0, NULL, UTC_TIMESTAMP() + INTERVAL 48 HOUR),
            IF(myside = 0, UTC_TIMESTAMP(), NULL), IF(myside = 0, _UserID, NULL), IF(myside = 0, IFNULL(mybyname, ''), ''), IF(myside = 0, 'board', NULL));
    SET myresult = LAST_INSERT_ID();
    UPDATE `LadderChallenges` SET `ResultID` = myresult WHERE `ChallengeID` = _ChallengeID;
    IF myside = 0 THEN
        CALL `LadderResultFinish`(_ChallengeID);
    END IF;
    SELECT pa.`Name`, pb.`Name` INTO mynamea, mynameb FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        WHERE c.`ChallengeID` = _ChallengeID;
    CALL `LadderTellFill`(_ChallengeID);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF myside = 0 THEN
        SET myhr = LEFT(CONCAT('Uprava je upisala rezultat (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '.'), 255);
        SET myen = LEFT(CONCAT('The board entered the result (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '.'), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'ladder_decided', _ChallengeID, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpLadderTell` t WHERE t.`UserID` <> _UserID;
    ELSE
        SET myhr = LEFT(CONCAT('Rezultat za potvrdu (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '. Potvrdite ili osporite u 48 sati.'), 255);
        SET myen = LEFT(CONCAT('A result to confirm (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '. Confirm or dispute within 48 hours.'), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT t.`UserID`, _UserID, 'ladder_result', _ChallengeID, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpLadderTell` t WHERE t.`Side` = IF(myside = 1, 2, 1) AND t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'result' AS _set, r.`ResultID`, _ChallengeID AS `ChallengeID`, myclub AS `ClubID`, r.`Status`, r.`WinnerSide`, r.`ScoreText`,
           DATE_FORMAT(r.`ConfirmBy`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmBy`, c.`Moved`
        FROM `MatchResults` r INNER JOIN `LadderChallenges` c ON c.`ChallengeID` = _ChallengeID WHERE r.`ResultID` = myresult;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` IN ('ladder_result', 'ladder_decided') AND n.`RefID` = _ChallengeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
