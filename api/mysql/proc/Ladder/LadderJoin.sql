USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderJoin`;
DELIMITER $$
CREATE PROCEDURE `LadderJoin`(
    IN _UserID    INT UNSIGNED,
    IN _LadderID  INT UNSIGNED,
    IN _MemberID  INT UNSIGNED         -- my own record, or my child's as a FULL guardian
)
MyProc:BEGIN
    -- JOINING A LADDER (PLAN §4.20 step 2; task 73): "Moje" › Rang-lista › Pridruži se. WHO: the member themselves or a FULL guardian
    -- for their child -- never a helper, never another family (118106, a 403). The app's join page says it plainly first: the name,
    -- the place and the results are shown to the club's members on this ladder. WHEN: the club active (ClubWriteCheck, ClubSendCheck
    -- 'parents'), the feature on, the ladder open (118110); the member current and, with chosen groups, in one of them now (118107);
    -- not on it already (118108). THE PLAYER GOES TO THE BOTTOM (LadderPlaceSet 'join', under the ladder's row lock); a player who
    -- left comes back on the same row (the history stays with it).
    -- Codes: 117003 | 117004 | 117009 | 118035-118037 | 118106 | 118107 | 118108 | 118109 | 118110.
    -- Sets: player { LadderPlayerID, LadderID, ClubID, Position }.
    DECLARE myclub, mymemberclub, myplayer, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myladderstatus, myscope VARCHAR(10) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myplayerstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderJoin: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `LadderAccessGet`(_UserID, _LadderID, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberAccessCheck`(_UserID, IFNULL(_MemberID, 0), mylevel, mymemberclub);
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
    SELECT l.`Status`, l.`JoinScope` INTO myladderstatus, myscope FROM `Ladders` l WHERE l.`LadderID` = _LadderID;
    IF myladderstatus <> 'open' THEN
        SELECT 118110 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101) INTO myname FROM `ClubMembers` m
        WHERE m.`MemberID` = _MemberID AND m.`ClubID` = myclub AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    IF myname = '' OR (myscope = 'groups' AND NOT EXISTS (
            SELECT 1 FROM `MemberGroups` mg INNER JOIN `LadderGroups` lg ON lg.`GroupID` = mg.`GroupID` AND lg.`LadderID` = _LadderID
            WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL)) THEN
        SELECT 118107 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT l.`LadderID` INTO mylock FROM `Ladders` l WHERE l.`LadderID` = _LadderID FOR UPDATE;
    SELECT p.`LadderPlayerID`, p.`Status` INTO myplayer, myplayerstatus FROM `LadderPlayers` p
        WHERE p.`LadderID` = _LadderID AND p.`MemberID` = _MemberID LIMIT 1 FOR UPDATE;
    IF myplayerstatus = 'active' THEN
        ROLLBACK;
        SELECT 118108 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplayer = 0 THEN
        INSERT INTO `LadderPlayers` (`LadderID`, `MemberID`, `Name`, `Position`, `Status`, `JoinedByUserID`, `JoinedByName`)
            VALUES (_LadderID, _MemberID, myname, NULL, 'active', _UserID, IFNULL(mybyname, ''));
        SET myplayer = LAST_INSERT_ID();
    ELSE
        UPDATE `LadderPlayers` SET `Status` = 'active', `Position` = NULL, `Name` = myname, `JoinedAt` = UTC_TIMESTAMP(), `JoinedByUserID` = _UserID,
                `JoinedByName` = IFNULL(mybyname, ''), `LastDropAt` = NULL, `LeftAt` = NULL, `LeftByUserID` = NULL, `LeftByName` = '', `LeftReason` = ''
            WHERE `LadderPlayerID` = myplayer;
    END IF;
    CALL `LadderPlaceSet`(_LadderID, myplayer, 0, 'join', NULL, NULL, '', '');
    COMMIT;
    SELECT 'player' AS _set, p.`LadderPlayerID`, p.`LadderID`, myclub AS `ClubID`, p.`Position`
        FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = myplayer;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
