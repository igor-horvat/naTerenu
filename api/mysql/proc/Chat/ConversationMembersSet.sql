USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationMembersSet`;
DELIMITER $$
CREATE PROCEDURE `ConversationMembersSet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED,
    IN _Add            TEXT,     -- JSON array of UserIDs, or NULL
    IN _Remove         TEXT      -- JSON array of UserIDs, or NULL
)
MyProc:BEGIN
    -- ADD AND REMOVE PEOPLE IN A CONVERSATION STAFF MADE (custom only: 117827; task 18): any STAFF member of it (117828).
    -- Added: ChatPickCheck's rule (standing; a minor only with a guardian who has an account); they see what is said from
    -- then on. Removed: never a minor's guardian that rule 2 put there (117826: Source 'auto' -- they go when the child
    -- goes), never oneself (that is "leave"). System lines added:<ids> / removed:<ids>; then ChatRosterSync (the guardians
    -- of a new minor come in; of a removed one go). Set 'change' { ConversationID, AddedIDs, RemovedIDs, MemberIDs }.
    DECLARE mycode, mywc, mysend, mynonstaff, myauto INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystanding VARCHAR(10) DEFAULT '';
    DECLARE mylast, mymsg BIGINT UNSIGNED DEFAULT 0;
    DECLARE myadded, myremoved, myaddednames, myremovednames TEXT DEFAULT NULL;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ConversationMembersSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind <> 'custom' THEN
        SELECT 117827 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`Standing` INTO mystanding FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID AND cm.`LeftAt` IS NULL LIMIT 1;
    IF mystanding <> 'staff' THEN
        SELECT 117828 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ChatPickCheck`(myclub, IFNULL(_Add, '[]'), mycode);
    IF mycode <> 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpChatPick;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    DELETE p FROM tmpChatPick p INNER JOIN `ConversationMembers` cm ON cm.`ConversationID` = _ConversationID AND cm.`UserID` = p.`UserID` AND cm.`LeftAt` IS NULL;
    DROP TEMPORARY TABLE IF EXISTS tmpChatOut;
    CREATE TEMPORARY TABLE tmpChatOut (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    IF _Remove IS NOT NULL AND JSON_VALID(_Remove) = 1 THEN
        INSERT IGNORE INTO tmpChatOut (`UserID`)
            SELECT j.`u` FROM JSON_TABLE(_Remove, '$[*]' COLUMNS (`u` INT UNSIGNED PATH '$')) j WHERE IFNULL(j.`u`, 0) > 0 AND j.`u` <> _UserID;
    END IF;
    SELECT COUNT(*) INTO myauto FROM tmpChatOut o INNER JOIN `ConversationMembers` cm
        ON cm.`ConversationID` = _ConversationID AND cm.`UserID` = o.`UserID` AND cm.`LeftAt` IS NULL AND cm.`Source` = 'auto';
    IF myauto > 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpChatPick; DROP TEMPORARY TABLE IF EXISTS tmpChatOut;
        SELECT 117826 AS exit_code; LEAVE MyProc;
    END IF;
    DELETE o FROM tmpChatOut o WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = o.`UserID` AND cm.`LeftAt` IS NULL);
    SELECT COUNT(*) INTO mynonstaff FROM tmpChatPick WHERE `Standing` <> 'staff';
    IF mynonstaff > 0 THEN
        CALL `ClubSendCheck`(myclub, 'parents', mysend);
        IF mysend <> 0 THEN
            DROP TEMPORARY TABLE IF EXISTS tmpChatPick; DROP TEMPORARY TABLE IF EXISTS tmpChatOut;
            SELECT mysend AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT GROUP_CONCAT(p.`UserID` ORDER BY p.`UserID`) INTO myadded FROM tmpChatPick p;
    SELECT GROUP_CONCAT(o.`UserID` ORDER BY o.`UserID`) INTO myremoved FROM tmpChatOut o;
    -- the system lines carry the NAMES (the app words "Ana Horvat je dodala: …" in the reader's language)
    SELECT LEFT(GROUP_CONCAT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) ORDER BY u.`Surname`, u.`Name` SEPARATOR ', '), 900) INTO myaddednames
        FROM tmpChatPick p INNER JOIN `Users` u ON u.`UserID` = p.`UserID`;
    SELECT LEFT(GROUP_CONCAT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) ORDER BY u.`Surname`, u.`Name` SEPARATOR ', '), 900) INTO myremovednames
        FROM tmpChatOut o INNER JOIN `Users` u ON u.`UserID` = o.`UserID`;
    SELECT IFNULL(MAX(m.`MessageID`), 0) INTO mylast FROM `Messages` m WHERE m.`ConversationID` = _ConversationID;
    START TRANSACTION;
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT _ConversationID, myclub, p.`UserID`, 'added', 'picked' FROM tmpChatPick p;
    UPDATE `ConversationMembers` cm INNER JOIN tmpChatPick p ON p.`UserID` = cm.`UserID`
        SET cm.`LeftAt` = NULL, cm.`LeftReason` = '', cm.`JoinedAt` = NOW(), cm.`Standing` = p.`Standing`, cm.`Source` = 'picked',
            cm.`ClearedUpToID` = mylast, cm.`LastReadMessageID` = mylast, cm.`HiddenAt` = NULL
        WHERE cm.`ConversationID` = _ConversationID;
    INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`, `ClearedUpToID`, `LastReadMessageID`)
        SELECT _ConversationID, p.`UserID`, p.`Standing`, 'picked', mylast, mylast FROM tmpChatPick p
        WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` cm WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = p.`UserID`);
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT _ConversationID, myclub, o.`UserID`, 'removed', 'picked' FROM tmpChatOut o;
    UPDATE `ConversationMembers` cm INNER JOIN tmpChatOut o ON o.`UserID` = cm.`UserID`
        SET cm.`LeftAt` = NOW(), cm.`LeftReason` = 'removed'
        WHERE cm.`ConversationID` = _ConversationID AND cm.`LeftAt` IS NULL;
    IF myadded IS NOT NULL THEN
        CALL `MessageInsert`(_ConversationID, myclub, _UserID, 'system', CONCAT('added:', IFNULL(myaddednames, '')), NULL, mymsg);
    END IF;
    IF myremoved IS NOT NULL THEN
        CALL `MessageInsert`(_ConversationID, myclub, _UserID, 'system', CONCAT('removed:', IFNULL(myremovednames, '')), NULL, mymsg);
    END IF;
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS tmpChatPick; DROP TEMPORARY TABLE IF EXISTS tmpChatOut;
    SELECT 'change' AS _set, _ConversationID AS `ConversationID`, IFNULL(myadded, '') AS `AddedIDs`, IFNULL(myremoved, '') AS `RemovedIDs`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = _ConversationID AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
