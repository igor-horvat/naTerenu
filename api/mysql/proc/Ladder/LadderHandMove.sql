USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderHandMove`;
DELIMITER $$
CREATE PROCEDURE `LadderHandMove`(
    IN _UserID    INT UNSIGNED,
    IN _PlayerID  INT UNSIGNED,         -- LadderPlayers.LadderPlayerID (active)
    IN _ToPos     INT,                  -- the new place, 1..N
    IN _Reason    VARCHAR(200)          -- why (3-200)
)
MyProc:BEGIN
    -- THE BOARD MOVES A PLAYER BY HAND (PLAN §4.20 step 4; task 73): the president or the secretary (117002), ClubWriteCheck; an active
    -- player of the ladder (118112), a place 1..N that is not theirs now, and a reason (118122). THE ONE MOVE (LadderPlaceSet 'hand'
    -- with who and why; the players between shift by one), logged in LadderMoves and AUDITED by the controller (ladder.move). The
    -- player's adults are told ('ladder_moved'). A live challenge goes on: its result moves by the places then.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118109 | 118112 | 118122.
    -- Sets: move { LadderID, ClubID, LadderPlayerID, FromPos, ToPos }, alerts.
    DECLARE myclub, myladder, mylock, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE myfrom, mycount INT DEFAULT NULL;
    DECLARE myreason VARCHAR(200) DEFAULT TRIM(IFNULL(_Reason, ''));
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myladdername VARCHAR(60) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LadderHandMove: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT p.`LadderID`, p.`Status`, IFNULL(p.`MemberID`, 0), p.`Name` INTO myladder, mystatus, mymember, myname
        FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = IFNULL(_PlayerID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    IF myclub = 0 OR mystaff = 0 THEN
        SELECT 118109 AS exit_code; LEAVE MyProc;
    END IF;
    IF myboard = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'active' THEN
        SELECT 118112 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT l.`Name` INTO myladdername FROM `Ladders` l WHERE l.`LadderID` = myladder;
    START TRANSACTION;
    SELECT l.`LadderID` INTO mylock FROM `Ladders` l WHERE l.`LadderID` = myladder FOR UPDATE;
    SELECT p.`Position` INTO myfrom FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = _PlayerID;
    SELECT COUNT(*) INTO mycount FROM `LadderPlayers` p WHERE p.`LadderID` = myladder AND p.`Position` IS NOT NULL;
    IF CHAR_LENGTH(myreason) < 3 OR IFNULL(_ToPos, 0) < 1 OR _ToPos > mycount OR _ToPos = myfrom THEN
        ROLLBACK;
        SELECT 118122 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LadderPlaceSet`(myladder, _PlayerID, _ToPos, 'hand', NULL, _UserID, IFNULL(mybyname, ''), myreason);
    -- the player's adults (the tell list of no challenge: built here from the record)
    DROP TEMPORARY TABLE IF EXISTS `tmpLadderTell`;
    CREATE TEMPORARY TABLE `tmpLadderTell` (`UserID` int(11) UNSIGNED NOT NULL PRIMARY KEY, `LangID` int(11) UNSIGNED NOT NULL DEFAULT 5) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpLadderTell` (`UserID`, `LangID`)
        SELECT u.`UserID`, u.`LangID` FROM `ClubMembers` m INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        INNER JOIN `Users` u ON u.`UserID` = pe.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1 WHERE m.`MemberID` = mymember;
    INSERT IGNORE INTO `tmpLadderTell` (`UserID`, `LangID`)
        SELECT u.`UserID`, u.`LangID` FROM `ClubMembers` m
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1 WHERE m.`MemberID` = mymember;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF mycode = 0 THEN
        SET myhr = LEFT(CONCAT('Rang-lista ', myladdername, ': uprava je pomaknula igrača ', myname, ' s ', myfrom, '. na ', _ToPos, '. mjesto (', myreason, ').'), 255);
        SET myen = LEFT(CONCAT('Ladder ', myladdername, ': the board moved ', myname, ' from ', myfrom, ' to ', _ToPos, ' (', myreason, ').'), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT t.`UserID`, _UserID, 'ladder_moved', myladder, IF(t.`LangID` = 5, myhr, myen)
            FROM `tmpLadderTell` t WHERE t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'move' AS _set, myladder AS `LadderID`, myclub AS `ClubID`, _PlayerID AS `LadderPlayerID`, myfrom AS `FromPos`, _ToPos AS `ToPos`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'ladder_moved' AND n.`FromUserID` <=> _UserID AND n.`RefID` = myladder;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
