USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderChallengeCreate`;
DELIMITER $$
CREATE PROCEDURE `LadderChallengeCreate`(
    IN _UserID        INT UNSIGNED,
    IN _ChallengerID  INT UNSIGNED,     -- my player on the ladder (LadderPlayerID): my own record's, or my child's as a FULL guardian
    IN _ChallengedID  INT UNSIGNED      -- the player challenged, up to RangeUp places above
)
MyProc:BEGIN
    -- A CHALLENGE (PLAN §4.20 step 3; task 73): "Moje" › Rang-lista › Izazovi. WHO: the challenger's adult (own, a FULL guardian --
    -- never a helper: 118106). WHEN: the club active (ClubWriteCheck, ClubSendCheck 'parents'), the feature on. THEN, UNDER THE
    -- LADDER'S ROW LOCK and in ladderRules.ts challengeRefusal's order: the ladder open (118110), both on it (118112), the challenged
    -- 1..RangeUp places above (118113), neither in a live challenge (118114), the challenged not safe from this challenger -- they
    -- defended against them within SafeDays (118115). The answer is due in AnswerDays (Zagreb's days, the last inclusive). The
    -- challenged side's adults (the player's own account and every full guardian) get 'ladder_challenged' and a push. NO
    -- CONVERSATION IS MADE: a challenge's times and answers are its fields (PLAN §4.9 rule 1).
    -- Codes: 117003 | 117004 | 117009 | 118035-118037 | 118106 | 118109 | 118110 | 118112-118115.
    -- Sets: challenge { ChallengeID, LadderID, ClubID, AnswerBy }, alerts.
    DECLARE myclub, myladder, mychladder, mymember, mymemberclub, mylock, mychallenge INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myladderstatus, myrule VARCHAR(10) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE myrange, myanswerdays, mysafedays INT DEFAULT 0;
    DECLARE myposa, myposb INT DEFAULT NULL;
    DECLARE mynamea, mynameb VARCHAR(101) DEFAULT '';
    DECLARE mytoday, myanswerby, mysafe DATE DEFAULT NULL;
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderChallengeCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    SELECT p.`LadderID`, IFNULL(p.`MemberID`, 0) INTO myladder, mymember FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = IFNULL(_ChallengerID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymember > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymember, mylevel, mymemberclub);
    END IF;
    IF mylevel NOT IN ('own', 'full') OR mymemberclub <> myclub THEN
        SELECT 118106 AS exit_code; LEAVE MyProc;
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
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT l.`LadderID`, l.`Status`, l.`Name`, l.`RangeUp`, l.`AnswerDays`, l.`SafeDays`, l.`Unanswered`
        INTO mylock, myladderstatus, myladdername, myrange, myanswerdays, mysafedays, myrule
        FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
    IF myladderstatus <> 'open' THEN
        ROLLBACK;
        SELECT 118110 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IF(p.`Status` = 'active', p.`Position`, NULL), p.`Name` INTO myposa, mynamea FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = _ChallengerID;
    SELECT IF(p.`Status` = 'active', p.`Position`, NULL), p.`Name`, p.`LadderID` INTO myposb, mynameb, mychladder
        FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = IFNULL(_ChallengedID, 0);
    IF myposa IS NULL OR myposb IS NULL OR mychladder <> myladder THEN
        ROLLBACK;
        SELECT 118112 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT (myposb < myposa AND myposa - myposb <= myrange) THEN
        ROLLBACK;
        SELECT 118113 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `LadderChallenges` c WHERE c.`Live` = 1
               AND (c.`ChallengerID` IN (_ChallengerID, _ChallengedID) OR c.`ChallengedID` IN (_ChallengerID, _ChallengedID))) THEN
        ROLLBACK;
        SELECT 118114 AS exit_code; LEAVE MyProc;
    END IF;
    -- the safe days: the challenged defended against this challenger (won a match it challenged)
    IF mysafedays > 0 THEN
        SELECT MAX(DATE(CONVERT_TZ(c.`ClosedAt`, 'UTC', 'Europe/Zagreb'))) + INTERVAL mysafedays DAY INTO mysafe
            FROM `LadderChallenges` c
            WHERE c.`ChallengerID` = _ChallengerID AND c.`ChallengedID` = _ChallengedID AND c.`Status` = 'played' AND c.`Outcome` = 'challenged';
        IF mysafe IS NOT NULL AND mytoday <= mysafe THEN
            ROLLBACK;
            SELECT 118115 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SET myanswerby = mytoday + INTERVAL myanswerdays DAY;
    INSERT INTO `LadderChallenges` (`LadderID`, `ClubID`, `ChallengerID`, `ChallengedID`, `ChallengerPos`, `ChallengedPos`, `Status`, `Live`, `AnswerBy`,
            `CreatedByUserID`, `CreatedByName`)
        VALUES (myladder, myclub, _ChallengerID, _ChallengedID, myposa, myposb, 'open', 1, myanswerby, _UserID, IFNULL(mybyname, ''));
    SET mychallenge = LAST_INSERT_ID();
    -- the challenged side is told
    CALL `LadderTellFill`(mychallenge);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myhr = LEFT(CONCAT('Izazov (', myladdername, '): ', mynamea, ' (', myposa, '.) izaziva ', mynameb, ' (', myposb, '.). Odgovor do ',
               DATE_FORMAT(myanswerby, '%e.%c.'), '.'), 255);
    SET myen = LEFT(CONCAT('Challenge (', myladdername, '): ', mynamea, ' (', myposa, ') challenges ', mynameb, ' (', myposb, '). Answer by ',
               DAY(myanswerby), ' ', ELT(MONTH(myanswerby), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), '.'), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'ladder_challenged', mychallenge, IF(t.`LangID` = 5, myhr, myen)
        FROM `tmpLadderTell` t WHERE t.`Side` = 2 AND t.`UserID` <> _UserID;
    COMMIT;
    SELECT 'challenge' AS _set, mychallenge AS `ChallengeID`, myladder AS `LadderID`, myclub AS `ClubID`, myanswerby AS `AnswerBy`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_challenged' AND n.`RefID` = mychallenge;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
