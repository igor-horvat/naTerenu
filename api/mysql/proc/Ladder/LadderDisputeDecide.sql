USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderDisputeDecide`;
DELIMITER $$
CREATE PROCEDURE `LadderDisputeDecide`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED,
    IN _Decision     VARCHAR(10),       -- 'upheld' the result stands | 'replaced' by the board's score | 'void' no result, no move
    IN _Kind         VARCHAR(10),       -- 'replaced': the board's result
    IN _Sets         JSON,
    IN _WinnerSide   TINYINT UNSIGNED,
    IN _RetiredSide  TINYINT UNSIGNED,
    IN _Note         VARCHAR(300)       -- why (3-300)
)
MyProc:BEGIN
    -- THE BOARD DECIDES A DISPUTE (PLAN §4.20 step 4; task 73): the president or the secretary (117002 for another role; 118116 for
    -- somebody with none), a disputed result (118125), a note (118121). UPHELD: the entered result is confirmed ('board') and moves
    -- the ladder; REPLACED: the board's score (MatchScoreCheck, 118119) is a new confirmed result, the old one 'replaced' (kept), and
    -- moves the ladder by its winner; VOID: no result, the challenge 'void', nobody moves. Both sides are told ('ladder_decided').
    -- AUDITED by the controller (ladder.decide). ClubWriteCheck.
    -- Codes: 117002 | 117003 | 117004 | 118116 | 118119 | 118121 | 118125.
    -- Sets: result { ResultID, ChallengeID, ClubID, Decision, Status, ScoreText, Moved }, alerts.
    DECLARE myclub, myladder, mylock, myresult, mynew INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, mywinner TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mynote VARCHAR(300) DEFAULT TRIM(IFNULL(_Note, ''));
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE mynamea, mynameb VARCHAR(101) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mymoved TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderDisputeDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT c.`LadderID` INTO myladder FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mystaff = 0 THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    IF myboard = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Decision, '') NOT IN ('upheld', 'replaced', 'void') THEN
        SELECT 118125 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(mynote) < 3 THEN
        SELECT 118121 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Decision = 'replaced' THEN
        CALL `MatchScoreCheck`(_Kind, _Sets, _WinnerSide, _RetiredSide, mywinner, mytext, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT l.`Name` INTO myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder;
    START TRANSACTION;
    SELECT l.`LadderID` INTO mylock FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
    SELECT r.`ResultID`, r.`Status` INTO myresult, myrstatus
        FROM `LadderChallenges` c INNER JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
        WHERE c.`ChallengeID` = _ChallengeID AND c.`Status` = 'accepted' FOR UPDATE;
    IF myrstatus IS NULL OR myrstatus <> 'disputed' THEN
        ROLLBACK;
        SELECT 118125 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MatchResults` SET `DecidedAt` = UTC_TIMESTAMP(), `DecidedByUserID` = _UserID, `DecidedByName` = IFNULL(mybyname, ''), `Decision` = _Decision,
            `DecisionNote` = mynote,
            `Status` = IF(_Decision = 'upheld', 'confirmed', IF(_Decision = 'replaced', 'replaced', 'void')),
            `ConfirmedAt` = IF(_Decision = 'upheld', UTC_TIMESTAMP(), `ConfirmedAt`),
            `ConfirmedByUserID` = IF(_Decision = 'upheld', _UserID, `ConfirmedByUserID`),
            `ConfirmedByName` = IF(_Decision = 'upheld', IFNULL(mybyname, ''), `ConfirmedByName`),
            `ConfirmedHow` = IF(_Decision = 'upheld', 'board', `ConfirmedHow`)
        WHERE `ResultID` = myresult;
    IF _Decision = 'replaced' THEN
        INSERT INTO `MatchResults` (`ClubID`, `Context`, `RefID`, `Kind`, `Sets`, `ScoreText`, `WinnerSide`, `RetiredSide`, `Status`, `EnteredSide`,
                `EnteredByUserID`, `EnteredByName`, `ConfirmedAt`, `ConfirmedByUserID`, `ConfirmedByName`, `ConfirmedHow`,
                `DecidedAt`, `DecidedByUserID`, `DecidedByName`, `Decision`, `DecisionNote`)
            VALUES (myclub, 'ladder', _ChallengeID, _Kind, IF(_Kind = 'walkover', NULL, _Sets), mytext, mywinner, IF(_Kind = 'retired', _RetiredSide, NULL),
                'confirmed', 0, _UserID, IFNULL(mybyname, ''), UTC_TIMESTAMP(), _UserID, IFNULL(mybyname, ''), 'board',
                UTC_TIMESTAMP(), _UserID, IFNULL(mybyname, ''), 'replaced', mynote);
        SET mynew = LAST_INSERT_ID();
        UPDATE `LadderChallenges` SET `ResultID` = mynew WHERE `ChallengeID` = _ChallengeID;
    END IF;
    IF _Decision = 'void' THEN
        UPDATE `LadderChallenges` SET `Status` = 'void', `Live` = 0, `ClosedAt` = UTC_TIMESTAMP() WHERE `ChallengeID` = _ChallengeID;
    ELSE
        CALL `LadderResultFinish`(_ChallengeID);
    END IF;
    SELECT c.`Moved`, pa.`Name`, pb.`Name`, IFNULL(r.`ScoreText`, '') INTO mymoved, mynamea, mynameb, mytext FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        LEFT JOIN `MatchResults` r ON r.`ResultID` = c.`ResultID`
        WHERE c.`ChallengeID` = _ChallengeID;
    CALL `LadderTellFill`(_ChallengeID);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myhr = LEFT(CONCAT('Uprava je odlučila (', myladdername, '): ', mynamea, ' – ', mynameb, ', ',
               IF(_Decision = 'void', 'rezultat je poništen, rang-lista se ne mijenja', CONCAT('rezultat ', mytext)), '. ', mynote), 255);
    SET myen = LEFT(CONCAT('The board decided (', myladdername, '): ', mynamea, ' – ', mynameb, ', ',
               IF(_Decision = 'void', 'the result is void, the ladder does not change', CONCAT('result ', mytext)), '. ', mynote), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT t.`UserID`, _UserID, 'ladder_decided', _ChallengeID, IF(t.`LangID` = 5, myhr, myen)
        FROM `tmpLadderTell` t WHERE t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'result' AS _set, IF(mynew > 0, mynew, myresult) AS `ResultID`, _ChallengeID AS `ChallengeID`, myclub AS `ClubID`, _Decision AS `Decision`,
           IF(_Decision = 'void', 'void', 'confirmed') AS `Status`, mytext AS `ScoreText`, mymoved AS `Moved`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_decided' AND n.`RefID` = _ChallengeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
