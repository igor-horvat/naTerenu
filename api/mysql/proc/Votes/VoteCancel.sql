USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteCancel`;
DELIMITER $$
CREATE PROCEDURE `VoteCancel`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED,
    IN _Reason VARCHAR(300)        -- why (3..300 characters): the board and everybody told read it
)
MyProc:BEGIN
    -- THE BOARD CANCELS A VOTE IT CALLED (task 80; PLAN §4.25 step 5: a mistake is cancelled and called again; the number stays used,
    -- the roll and its log stay as they were). The president or the secretary of the vote's club (VoteBoardAccess: any other caller
    -- 118231; the treasurer 118226), ClubWriteCheck, a reason (118233), not already cancelled (118245). An alert `vote_cancelled` goes to
    -- whoever the call told -- the roll's own accounts and the full guardians of a member under 18 (or with no date of birth), never
    -- the caller -- when ClubSendCheck 'parents' passes.
    -- Task 81: a vote may be cancelled UNTIL IT IS COUNTED (118250 after: the vote's clock runs first), also while it is open -- the
    -- casts and the box stay, nothing is counted, and the chain gets its `cancelled` event with the reason.
    -- Sets: vote { VoteID, Status }, alerts [{ NotificationID, UserID, Type, RefID, Message, Push }].
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE mytitle VARCHAR(200) DEFAULT '';
    DECLARE myno INT UNSIGNED DEFAULT 0;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myfinished DATETIME DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mymode VARCHAR(10) DEFAULT 'vote';
    DECLARE myopenedat DATETIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VoteCancel: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF myclub = 0 OR mycode <> 0 THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118226 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) < 3 THEN
        SELECT 118233 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mysendcode);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteTell`;
    CREATE TEMPORARY TABLE `tmpVoteTell` (
        `UserID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `LangID` int(11) UNSIGNED NOT NULL DEFAULT 5,
        `Push`   tinyint(1) UNSIGNED NOT NULL DEFAULT 1
    ) ENGINE=MEMORY;
    IF mysendcode = 0 THEN
        INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
            SELECT p.`UserID` FROM `VoteRoll` r
            INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
            WHERE r.`VoteID` = _VoteID AND p.`UserID` IS NOT NULL AND p.`UserID` <> _UserID;
        INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
            SELECT g.`AdultUserID` FROM `VoteRoll` r
            INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
            WHERE r.`VoteID` = _VoteID AND (r.`Age` IS NULL OR r.`Age` < 18) AND g.`AdultUserID` <> _UserID;
        DELETE t FROM `tmpVoteTell` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID` WHERE u.`DeletedAt` IS NOT NULL;
        UPDATE `tmpVoteTell` t
            INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
            LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = t.`UserID` AND p.`ClubID` = myclub
            SET t.`Push` = IFNULL(p.`PushOn`, 1), t.`LangID` = IFNULL(u.`LangID`, 5);
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    SELECT v.`Status`, v.`Title`, v.`No`, v.`Year`, v.`Mode`, v.`OpenedAt` INTO mystate, mytitle, myno, myyear, mymode, myopenedat FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF mystate = 'cancelled' THEN
        ROLLBACK;
        SELECT 118245 AS exit_code; LEAVE MyProc;
    END IF;
    -- task 82: a session is cancelled only before it opens (after that it is ended or postponed); a round never (its result stands)
    IF mymode = 'round' OR (mymode = 'session' AND (myopenedat IS NOT NULL OR mystate <> 'called')) THEN
        ROLLBACK;
        SELECT 118295 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteTickApply`(_VoteID);
    SELECT v.`FinishedAt` INTO myfinished FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    IF myfinished IS NOT NULL THEN
        COMMIT;
        SELECT 118250 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Votes` v
        SET v.`Status` = 'cancelled', v.`CancelledByUserID` = _UserID, v.`CancelledByName` = IFNULL(myname, ''),
            v.`CancelledAt` = UTC_TIMESTAMP(), v.`CancelReason` = LEFT(TRIM(_Reason), 300)
        WHERE v.`VoteID` = _VoteID AND v.`Status` = 'called';
    IF EXISTS (SELECT 1 FROM `VoteChain` c WHERE c.`VoteID` = _VoteID) THEN
        CALL `VoteChainAdd`(_VoteID, 'cancelled', CAST(JSON_OBJECT('Reason', LEFT(TRIM(_Reason), 300)) AS CHAR CHARACTER SET utf8mb4), myseq, myhash);
    END IF;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'vote_cancelled', _VoteID,
               LEFT(CONCAT(IF(t.`LangID` = 1, 'Vote cancelled', 'Glasanje otkazano'), ' ', myno, '/', myyear, ' · ', IFNULL(myclubname, ''),
                           ': ', mytitle), 255)
        FROM `tmpVoteTell` t;
    COMMIT;
    SELECT 'vote' AS _set, v.`VoteID`, v.`ClubID`, v.`Status` FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(t.`Push`, 0) AS `Push`
        FROM `Notifications` n
        LEFT JOIN `tmpVoteTell` t ON t.`UserID` = n.`UserID`
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'vote_cancelled' AND n.`RefID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
