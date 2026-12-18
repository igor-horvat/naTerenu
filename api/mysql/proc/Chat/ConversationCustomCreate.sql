USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationCustomCreate`;
DELIMITER $$
CREATE PROCEDURE `ConversationCustomCreate`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _Title     VARCHAR(80),
    IN _MemberIDs TEXT          -- a JSON array of UserIDs (1..200), the maker not needed
)
MyProc:BEGIN
    -- A CONVERSATION STAFF MAKE ("Turnir Poreč"; PLAN §4.9; task 18): ONLY STAFF (a club role) -- 117823, a 403 --, a name
    -- (117824), members picked by ChatPickCheck's rule (standing; a minor only with a guardian who has an account). Then
    -- ChatRosterSync puts every picked minor's guardians in (RULE 2: 'auto', not removable) and works HasMinors out.
    -- Codes: 117823 | 117824 | 117825 | 117842 | 117003 | 117004 | 117009 (setup and somebody picked is not staff).
    -- Set 'conversation' { ConversationID, Created }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode, mywc, mysend, mynonstaff INT DEFAULT 0;
    DECLARE myconv INT UNSIGNED DEFAULT 0;
    DECLARE mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE mypicked INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ConversationCustomCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117823 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mywc);
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Title, ''))) < 2 THEN
        SELECT 117824 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatPickCheck`(_ClubID, _MemberIDs, mycode);
    IF mycode <> 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpChatPick;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    DELETE FROM tmpChatPick WHERE `UserID` = _UserID;
    -- (counted into a local: a temporary table read twice in one statement fails)
    SELECT COUNT(*) INTO mypicked FROM tmpChatPick;
    IF mypicked = 0 OR mypicked > 200 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpChatPick;
        SELECT 117825 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mynonstaff FROM tmpChatPick WHERE `Standing` <> 'staff';
    CALL `ClubSendCheck`(_ClubID, IF(mynonstaff > 0, 'parents', 'staff'), mysend);
    IF mysend <> 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpChatPick;
        SELECT mysend AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    INSERT INTO `Conversations` (`ClubID`, `Kind`, `Title`, `CreatedByUserID`) VALUES (_ClubID, 'custom', LEFT(TRIM(_Title), 80), _UserID);
    SET myconv = LAST_INSERT_ID();
    INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`) VALUES (myconv, _UserID, 'staff', 'picked');
    INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`)
        SELECT myconv, p.`UserID`, p.`Standing`, 'picked' FROM tmpChatPick p;
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT myconv, _ClubID, cm.`UserID`, 'added', 'picked' FROM `ConversationMembers` cm WHERE cm.`ConversationID` = myconv;
    CALL `MessageInsert`(myconv, _ClubID, _UserID, 'system', 'created', NULL, mymsg);
    CALL `ChatRosterSync`(_ClubID);
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS tmpChatPick;
    SELECT 'conversation' AS _set, myconv AS `ConversationID`, 1 AS `Created`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
