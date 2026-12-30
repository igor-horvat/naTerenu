USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderResultDispute`;
DELIMITER $$
CREATE PROCEDURE `LadderResultDispute`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED,
    IN _Reason       VARCHAR(300)
)
MyProc:BEGIN
    -- NE SLAŽEM SE (PLAN §4.20 step 4; task 73): the OTHER side's adult (118120) disputes a result waiting for them (118117), with a
    -- reason (3-300; 118121). The result 'disputed': nothing moves, the 48 hours stop; THE BOARD DECIDES (LadderDisputeDecide). The
    -- club's president(s) and secretary(ies) get 'ladder_disputed' and a push; both sides see it on the challenge's page.
    -- Codes: 117003 | 117004 | 118116 | 118117 | 118120 | 118121.
    -- Sets: result { ResultID, ChallengeID, ClubID, Status }, alerts.
    DECLARE myclub, myladder, mylock, myresult INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, mysides, myentered TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrstatus VARCHAR(10) DEFAULT NULL;
    DECLARE myreason VARCHAR(300) DEFAULT TRIM(IFNULL(_Reason, ''));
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
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderResultDispute: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT c.`LadderID` INTO myladder FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    CALL `LadderSidesOf`(_UserID, _ChallengeID, mysides);
    IF myclub = 0 OR mysee = 0 OR mysides = 0 THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 118121 AS exit_code; LEAVE MyProc;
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
    IF NOT ((myentered = 1 AND mysides & 2) OR (myentered = 2 AND mysides & 1)) THEN
        ROLLBACK;
        SELECT 118120 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MatchResults` SET `Status` = 'disputed', `DisputedAt` = UTC_TIMESTAMP(), `DisputedByUserID` = _UserID, `DisputedByName` = IFNULL(mybyname, ''),
            `DisputeReason` = myreason
        WHERE `ResultID` = myresult;
    SELECT pa.`Name`, pb.`Name` INTO mynamea, mynameb FROM `LadderChallenges` c
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        WHERE c.`ChallengeID` = _ChallengeID;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myhr = LEFT(CONCAT('Osporen rezultat (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '. Odlučuje uprava.'), 255);
    SET myen = LEFT(CONCAT('A disputed result (', myladdername, '): ', mynamea, ' – ', mynameb, ' ', mytext, '. The board decides.'), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT u.`UserID`, _UserID, 'ladder_disputed', _ChallengeID, IF(u.`LangID` = 5, myhr, myen)
        FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('president', 'secretary') AND r.`UserID` <> _UserID;
    COMMIT;
    SELECT 'result' AS _set, myresult AS `ResultID`, _ChallengeID AS `ChallengeID`, myclub AS `ClubID`, 'disputed' AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_disputed' AND n.`RefID` = _ChallengeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
