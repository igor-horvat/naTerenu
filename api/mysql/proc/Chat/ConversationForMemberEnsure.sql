USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationForMemberEnsure`;
DELIMITER $$
CREATE PROCEDURE `ConversationForMemberEnsure`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- "PORUKA IGRAČU I RODITELJIMA" (PLAN §4.9 rule 2; task 18): what the app offers a coach who wants to write to ONE MINOR
    -- PLAYER -- never a private chat (rule 1), but a conversation of the coach, the player (with an own account, 16+) and
    -- the player's FULL guardians (rule 2: added by ChatRosterSync as 'auto', not removable; for a player under 16 the
    -- guardians alone: "Poruka roditeljima"). Who: the president, the secretary, or a coach / team manager of a group the
    -- member is in now, or (task 72) the coach of a private lesson with the member, booked, from 30 days ago on (117829, a 403). One per (player, staff member): SystemKey 'player:<MemberID>:<UserID>'; asked again it
    -- reopens. A player of full age is written to directly (117843: the app opens the direct chat); nobody to write to --
    -- no account and no guardian with one -- is 117830. Codes also 117003 / 117004 / 117009 (setup: nothing to parents).
    -- Set 'conversation' { ConversationID, Created }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE myplayer INT UNSIGNED DEFAULT NULL;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mymine, myguards INT DEFAULT 0;
    DECLARE mywc, mysend INT DEFAULT 0;
    DECLARE mykey VARCHAR(40) DEFAULT '';
    DECLARE myconv INT UNSIGNED DEFAULT 0;
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylast, mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ConversationForMemberEnsure: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    SELECT m.`ClubID`, m.`BirthDate`, m.`LeftDate`, m.`PersonID` INTO myclub, mybirth, myleft, myperson
        FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117829 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SELECT COUNT(*) INTO mymine FROM `MemberGroups` mg
        INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = mg.`GroupID`
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`UserID` = _UserID AND r.`Active` = 1 AND r.`ClubID` = myclub
        WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL;
    IF mymine = 0 AND mycoach = 1 THEN
        -- task 72 (PLAN §4.19 step 7): the coach of a private lesson with this member -- booked, not cancelled, from 30 days ago on:
        -- a message about a lesson with a minor goes to the coach and every guardian (rule 2), never a private chat (rule 1)
        SELECT COUNT(*) INTO mymine FROM `LessonPlayers` lp INNER JOIN `Lessons` l ON l.`LessonID` = lp.`LessonID`
            WHERE lp.`MemberID` = _MemberID AND lp.`Live` = 1 AND l.`Status` = 'booked' AND l.`CoachUserID` = _UserID AND l.`ClubID` = myclub
              AND l.`EndLocal` >= CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') - INTERVAL 30 DAY;
    END IF;
    IF myrole = 0 OR (mypres = 0 AND mysec = 0 AND mymine = 0) THEN
        SELECT 117829 AS exit_code; LEAVE MyProc;
    END IF;
    IF myleft IS NOT NULL AND myleft <= CURDATE() THEN
        SELECT 117829 AS exit_code; LEAVE MyProc;
    END IF;
    IF mybirth IS NOT NULL AND mybirth <= CURDATE() - INTERVAL 18 YEAR THEN
        SELECT 117843 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mywc);
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    IF mysend <> 0 THEN
        SELECT mysend AS exit_code; LEAVE MyProc;
    END IF;
    -- the player's own account, from 16 by the record (rule 3)
    IF mybirth IS NOT NULL AND mybirth <= CURDATE() - INTERVAL 16 YEAR THEN
        SELECT p.`UserID` INTO myplayer FROM `Persons` p INNER JOIN `Users` u ON u.`UserID` = p.`UserID` AND u.`DeletedAt` IS NULL
            WHERE p.`PersonID` = myperson LIMIT 1;
    END IF;
    SELECT COUNT(*) INTO myguards FROM `Guardians` gd INNER JOIN `Users` u ON u.`UserID` = gd.`AdultUserID` AND u.`DeletedAt` IS NULL
        WHERE gd.`ChildPersonID` = myperson AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full' AND gd.`AdultUserID` <> _UserID;
    IF myguards = 0 THEN
        -- rule 1: without a guardian there is nobody this may be written to (the player alone would be a private chat)
        SELECT 117830 AS exit_code; LEAVE MyProc;
    END IF;
    SET mykey = CONCAT('player:', _MemberID, ':', _UserID);
    START TRANSACTION;
    SELECT c.`ConversationID` INTO myconv FROM `Conversations` c WHERE c.`ClubID` = myclub AND c.`SystemKey` = mykey LIMIT 1 FOR UPDATE;
    IF IFNULL(myconv, 0) = 0 THEN
        INSERT INTO `Conversations` (`ClubID`, `Kind`, `SystemKey`, `ForMemberID`, `Title`, `HasMinors`, `CreatedByUserID`)
            VALUES (myclub, 'player', mykey, _MemberID, '', 1, _UserID);
        SET myconv = LAST_INSERT_ID(), mycreated = 1;
        INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`) VALUES (myconv, _UserID, 'staff', 'picked');
        INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`) VALUES (myconv, myclub, _UserID, 'added', 'picked');
        IF myplayer IS NOT NULL AND myplayer <> _UserID THEN
            INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`, `ForMemberID`) VALUES (myconv, myplayer, 'player', 'picked', _MemberID);
            INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`) VALUES (myconv, myclub, myplayer, 'added', 'picked');
        END IF;
        CALL `MessageInsert`(myconv, myclub, _UserID, 'system', 'created', NULL, mymsg);
    ELSE
        SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mylast FROM `Messages` m WHERE m.`ConversationID` = myconv;
        UPDATE `Conversations` SET `ClosedAt` = NULL, `ClosedReason` = '' WHERE `ConversationID` = myconv;
        INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
            SELECT myconv, myclub, cm.`UserID`, 'added', 'picked' FROM `ConversationMembers` cm
            WHERE cm.`ConversationID` = myconv AND cm.`UserID` = _UserID AND cm.`LeftAt` IS NOT NULL;
        UPDATE `ConversationMembers` SET `LeftAt` = NULL, `LeftReason` = '', `JoinedAt` = NOW(), `ClearedUpToID` = mylast, `LastReadMessageID` = mylast,
                `Standing` = 'staff', `Source` = 'picked'
            WHERE `ConversationID` = myconv AND `UserID` = _UserID AND `LeftAt` IS NOT NULL;
        IF myplayer IS NOT NULL AND myplayer <> _UserID THEN
            INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`, `ForMemberID`, `ClearedUpToID`, `LastReadMessageID`)
                SELECT myconv, myplayer, 'player', 'picked', _MemberID, mylast, mylast FROM DUAL
                WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` cm WHERE cm.`ConversationID` = myconv AND cm.`UserID` = myplayer);
        END IF;
    END IF;
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'conversation' AS _set, myconv AS `ConversationID`, mycreated AS `Created`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
