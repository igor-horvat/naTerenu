USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MessagePollVote`;
DELIMITER $$
CREATE PROCEDURE `MessagePollVote`(
    IN _PollID    INT UNSIGNED,
    IN _UserID    INT UNSIGNED,
    IN _OptionIDs VARCHAR(2000)   -- a JSON array of OptionIDs: the caller's WHOLE choice now; '[]' takes the vote back
)
MyProc:BEGIN
    -- VOTE, CHANGE THE VOTE, TAKE IT BACK (weAndMe's MessagePollVote; task 18): replaced as a whole, so a single-choice poll
    -- never holds two answers of one person (117820); every option must be this poll's (117820); a closed poll takes none
    -- (117819); a poll of a deleted message, or out of the caller's history, is not found (117816, 403). A vote is taking
    -- part: it needs the right to write (ConversationAccessCheck's _WriteCode). Set 'poll' (who to tell).
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE mymsg, mycleared BIGINT UNSIGNED DEFAULT 0;
    DECLARE mymulti, myopen, mydeleted, myminors TINYINT UNSIGNED DEFAULT 0;
    DECLARE myconv, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE mycount, mybad INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MessagePollVote: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    SELECT pl.`MessageID`, pl.`IsMultiple`,
           IF(pl.`ClosedAt` IS NULL AND (pl.`CloseAt` IS NULL OR pl.`CloseAt` > UTC_TIMESTAMP()), 1, 0),
           m.`ConversationID`, m.`IsDeleted`
        INTO mymsg, mymulti, myopen, myconv, mydeleted
        FROM `MessagePolls` pl INNER JOIN `Messages` m ON m.`MessageID` = pl.`MessageID`
        WHERE pl.`PollID` = _PollID LIMIT 1;
    IF IFNULL(myconv, 0) = 0 OR mydeleted = 1 THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ConversationAccessCheck`(myconv, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT cm.`ClearedUpToID` INTO mycleared FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = myconv AND cm.`UserID` = _UserID LIMIT 1;
    IF mymsg <= IFNULL(mycleared, 0) THEN
        SELECT 117816 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF myopen = 0 THEN
        SELECT 117819 AS exit_code; LEAVE MyProc;
    END IF;
    IF _OptionIDs IS NULL OR JSON_VALID(_OptionIDs) = 0 THEN
        SELECT 117820 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmpPollChoice;
    CREATE TEMPORARY TABLE tmpPollChoice (`OptionID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpPollChoice (`OptionID`)
        SELECT j.`oid` FROM JSON_TABLE(_OptionIDs, '$[*]' COLUMNS (`oid` INT UNSIGNED PATH '$')) j WHERE j.`oid` IS NOT NULL;
    SELECT COUNT(*) INTO mycount FROM tmpPollChoice;
    SELECT COUNT(*) INTO mybad FROM tmpPollChoice t
        LEFT JOIN `MessagePollOptions` po ON po.`OptionID` = t.`OptionID` AND po.`PollID` = _PollID
        WHERE po.`OptionID` IS NULL;
    IF mybad > 0 OR (mymulti = 0 AND mycount > 1) THEN
        DROP TEMPORARY TABLE IF EXISTS tmpPollChoice;
        SELECT 117820 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    DELETE FROM `MessagePollVotes` WHERE `PollID` = _PollID AND `UserID` = _UserID;
    INSERT INTO `MessagePollVotes` (`OptionID`, `UserID`, `PollID`) SELECT t.`OptionID`, _UserID, _PollID FROM tmpPollChoice t;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS tmpPollChoice;
    SELECT 'poll' AS _set, _PollID AS `PollID`, mymsg AS `MessageID`, myconv AS `ConversationID`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`) FROM `ConversationMembers` cm2
          WHERE cm2.`ConversationID` = myconv AND cm2.`LeftAt` IS NULL) AS `MemberIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
