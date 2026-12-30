USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteObjectionDecide`;
DELIMITER $$
CREATE PROCEDURE `VoteObjectionDecide`(
    IN _UserID      INT UNSIGNED,
    IN _ObjectionID INT UNSIGNED,
    IN _Accept      TINYINT UNSIGNED,   -- 1 = accepted: the roll is corrected for that member; 0 = refused
    IN _Note        VARCHAR(300)        -- the board's reason either way (3..300 characters): the objector reads it
)
MyProc:BEGIN
    -- THE BOARD DECIDES AN OBJECTION (task 80; PLAN §4.25 step 5): the president or the secretary of the vote's club (VoteBoardAccess:
    -- any other caller 118239; the treasurer 118226), ClubWriteCheck, while the vote is called and not started (118232), the objection
    -- still open (118240), a reason (118233). ACCEPTED = THE ROLL IS CORRECTED IN THE SAME TRANSACTION: that member's right to vote
    -- flips (VoteRollChangeApply, the log row naming this objection). An alert `vote_objection_decided` to who wrote it (ClubSendCheck
    -- 'parents').
    -- Sets: objection { ObjectionID, VoteID, MemberID, Status }, row { MemberID, Eligible, Reason }, alerts [...].
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub, myvote, mymember, myby, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE myopen, myelig TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myno INT UNSIGNED DEFAULT 0;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mylang INT UNSIGNED DEFAULT 5;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VoteObjectionDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    SELECT v.`ClubID`, o.`VoteID`, o.`MemberID`, IFNULL(o.`ByUserID`, 0), v.`No`, v.`Year` INTO myclub, myvote, mymember, myby, myno, myyear
        FROM `VoteObjections` o INNER JOIN `Votes` v ON v.`VoteID` = o.`VoteID` WHERE o.`ObjectionID` = _ObjectionID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF myclub = 0 OR mycode <> 0 THEN
        SELECT 118239 AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118226 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Note, ''))) < 3 THEN
        SELECT 118233 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mysendcode);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(u.`LangID`, 5) INTO mylang FROM `Users` u WHERE u.`UserID` = myby AND u.`DeletedAt` IS NULL LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    SELECT IF(v.`Status` = 'called' AND v.`StartsAt` > UTC_TIMESTAMP(), 1, 0) INTO myopen FROM `Votes` v WHERE v.`VoteID` = myvote FOR UPDATE;
    IF myopen = 0 THEN
        ROLLBACK;
        SELECT 118232 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT o.`Status` INTO mystate FROM `VoteObjections` o WHERE o.`ObjectionID` = _ObjectionID FOR UPDATE;
    IF mystate <> 'open' THEN
        ROLLBACK;
        SELECT 118240 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Accept, 0) = 1 THEN
        SELECT r.`Eligible` INTO myelig FROM `VoteRoll` r WHERE r.`VoteID` = myvote AND r.`MemberID` = mymember LIMIT 1;
        CALL `VoteRollChangeApply`(myvote, mymember, IF(myelig = 1, 0, 1), _Note, _ObjectionID, _UserID, myname, myrole, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `VoteObjections` o
        SET o.`Status` = IF(IFNULL(_Accept, 0) = 1, 'accepted', 'refused'), o.`DecidedByUserID` = _UserID,
            o.`DecidedByName` = IFNULL(myname, ''), o.`DecidedAt` = UTC_TIMESTAMP(), o.`Note` = LEFT(TRIM(_Note), 300)
        WHERE o.`ObjectionID` = _ObjectionID AND o.`Status` = 'open';
    IF mysendcode = 0 AND myby > 0 AND myby <> _UserID AND EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = myby AND u.`DeletedAt` IS NULL) THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            VALUES (myby, _UserID, 'vote_objection_decided', myvote,
                    LEFT(CONCAT(IF(mylang = 1, IF(IFNULL(_Accept, 0) = 1, 'Objection accepted', 'Objection refused'),
                                   IF(IFNULL(_Accept, 0) = 1, 'Prigovor prihvaćen', 'Prigovor odbijen')), ' ', myno, '/', myyear), 255));
    END IF;
    COMMIT;
    SELECT 'objection' AS _set, o.`ObjectionID`, o.`VoteID`, o.`MemberID`, o.`Status` FROM `VoteObjections` o WHERE o.`ObjectionID` = _ObjectionID;
    SELECT 'row' AS _set, r.`MemberID`, r.`Eligible`, r.`Reason` FROM `VoteRoll` r WHERE r.`VoteID` = myvote AND r.`MemberID` = mymember;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(p.`PushOn`, 1) AS `Push`
        FROM `Notifications` n
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = n.`UserID` AND p.`ClubID` = myclub
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'vote_objection_decided' AND n.`RefID` = myvote AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
