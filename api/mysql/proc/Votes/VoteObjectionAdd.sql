USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteObjectionAdd`;
DELIMITER $$
CREATE PROCEDURE `VoteObjectionAdd`(
    IN _UserID   INT UNSIGNED,
    IN _VoteID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Text     VARCHAR(500)      -- why the roll is wrong for this member (5..500 characters; the API checked it: 42259)
)
MyProc:BEGIN
    -- AN OBJECTION TO THE FROZEN ROLL, BEFORE THE VOTE (prigovor; task 80; PLAN §4.25 step 5): the member for themself (own) or a FULL
    -- guardian for a member under 18 (or with no date of birth) -- through MemberAccessCheck; a helper, or a guardian of a member of
    -- full age, never (118236, a 403); a member not the caller's 118231. The member must be on the vote's roll (118244), the vote
    -- called and not started (118237), no open objection for that member yet (118238). ClubWriteCheck. An alert `vote_objection` to
    -- the club's president and secretaries (ClubSendCheck 'staff'); the text is never in an alert.
    -- Sets: objection { ObjectionID, VoteID, MemberID, Status }, alerts [{ NotificationID, UserID, Type, RefID, Message, Push }].
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymclub, myclub, myid, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE myopen TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mymember VARCHAR(101) DEFAULT '';
    DECLARE myno INT UNSIGNED DEFAULT 0;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VoteObjectionAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, mymclub);
    SELECT v.`ClubID`, v.`No`, v.`Year` INTO myclub, myno, myyear FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    IF mylevel = '' OR myclub = 0 OR mymclub <> myclub
       OR NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = myclub AND c.`Status` IN ('active', 'paused')) THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`BirthDate`, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101) INTO mybirth, mymember
        FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF mylevel = 'helper' OR (mylevel = 'full' AND mybirth IS NOT NULL AND TIMESTAMPDIFF(YEAR, mybirth, mytoday) >= 18) THEN
        SELECT 118236 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _MemberID) THEN
        SELECT 118244 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Text, ''))) < 5 THEN
        SELECT 118233 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'staff', mysendcode);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    SELECT IF(v.`Status` = 'called' AND v.`StartsAt` > UTC_TIMESTAMP(), 1, 0) INTO myopen FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF myopen = 0 THEN
        ROLLBACK;
        SELECT 118237 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `VoteObjections` o WHERE o.`VoteID` = _VoteID AND o.`MemberID` = _MemberID AND o.`Status` = 'open') THEN
        ROLLBACK;
        SELECT 118238 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `VoteObjections` (`VoteID`, `MemberID`, `ByUserID`, `ByName`, `Text`, `Status`, `CreatedAt`)
        VALUES (_VoteID, _MemberID, _UserID, IFNULL(myname, ''), LEFT(TRIM(_Text), 500), 'open', UTC_TIMESTAMP());
    SET myid = LAST_INSERT_ID();
    IF mysendcode = 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT r.`UserID`, _UserID, 'vote_objection', _VoteID,
                   LEFT(CONCAT(IF(IFNULL(u.`LangID`, 5) = 1, 'Objection to the voter roll', 'Prigovor na popis birača'), ' ', myno, '/', myyear,
                               ': ', IFNULL(mymember, '')), 255)
            FROM `ClubRoles` r
            INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
            WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('president', 'secretary') AND r.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'objection' AS _set, o.`ObjectionID`, o.`VoteID`, o.`MemberID`, o.`Status` FROM `VoteObjections` o WHERE o.`ObjectionID` = myid;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(p.`PushOn`, 1) AS `Push`
        FROM `Notifications` n
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = n.`UserID` AND p.`ClubID` = myclub
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'vote_objection' AND n.`RefID` = _VoteID AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
