USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderResultConfirm`;
DELIMITER $$
CREATE PROCEDURE `LadderResultConfirm`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED
)
MyProc:BEGIN
    -- POTVRĐUJEM (PLAN §4.20 step 4; task 73): the OTHER side's adult -- not the side that entered it (118120) -- confirms a result
    -- waiting for them (118117 when none is). The result 'confirmed' ('player'), the challenge 'played' and THE MOVE (LadderResultFinish,
    -- under the ladder's row lock). The side that entered it is told ('ladder_result').
    -- Codes: 117003 | 117004 | 118116 | 118117 | 118120.
    -- Sets: result { ResultID, ChallengeID, ClubID, Status, WinnerSide, ScoreText, Moved }, alerts.
    DECLARE myclub, myladder, mylock, myresult INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, mysides, myentered TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE mynamea, mynameb VARCHAR(101) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mymoved TINYINT UNSIGNED DEFAULT 0;
    DECLARE mypos INT DEFAULT NULL;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderResultConfirm: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT c.`LadderID` INTO myladder FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    CALL `LadderSidesOf`(_UserID, _ChallengeID, mysides);
    IF myclub = 0 OR mysee = 0 OR mysides = 0 THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT l.`Name` INTO myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder;
    START TRANSACTION;
    SELECT l.`LadderID` INTO mylock FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
    SELECT r.`ResultID`, r.`Status`, r.`EnteredSide`, r.`ScoreText` INTO myresult, myrstatus, myentered, mytext
        FROM `LadderChallenges` c INNER JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
        WHERE c.`ChallengeID` = _ChallengeID AND c.`Status` = 'accepted' FOR UPDATE;
    IF myrstatus IS NULL OR myrstatus <> 'pending' THEN
        ROLLBACK;
        SELECT 118117 AS exit_code; LEAVE MyProc;
    END IF;
    -- the other side: a guardian of both players may confirm the entry they made for one of them
    IF NOT ((myentered = 1 AND mysides & 2) OR (myentered = 2 AND mysides & 1)) THEN
        ROLLBACK;
        SELECT 118120 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MatchResults` SET `Status` = 'confirmed', `ConfirmedAt` = UTC_TIMESTAMP(), `ConfirmedByUserID` = _UserID, `ConfirmedByName` = IFNULL(mybyname, ''),
            `ConfirmedHow` = 'player'
        WHERE `ResultID` = myresult;
    CALL `LadderResultFinish`(_ChallengeID);
    SELECT c.`Moved`, pa.`Name`, pb.`Name`, pa.`Position` INTO mymoved, mynamea, mynameb, mypos FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        WHERE c.`ChallengeID` = _ChallengeID;
    CALL `LadderTellFill`(_ChallengeID);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myhr = LEFT(CONCAT('Rezultat potvrđen (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '.',
               IF(mymoved = 1, CONCAT(' ', mynamea, ' je sada ', mypos, '.'), '')), 255);
    SET myen = LEFT(CONCAT('Result confirmed (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '.',
               IF(mymoved = 1, CONCAT(' ', mynamea, ' is now number ', mypos, '.'), '')), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT t.`UserID`, _UserID, 'ladder_result', _ChallengeID, IF(t.`LangID` = 5, myhr, myen)
        FROM `tmpLadderTell` t WHERE t.`Side` = myentered AND t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'result' AS _set, r.`ResultID`, _ChallengeID AS `ChallengeID`, myclub AS `ClubID`, r.`Status`, r.`WinnerSide`, r.`ScoreText`, mymoved AS `Moved`
        FROM `MatchResults` r WHERE r.`ResultID` = myresult;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_result' AND n.`RefID` = _ChallengeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
