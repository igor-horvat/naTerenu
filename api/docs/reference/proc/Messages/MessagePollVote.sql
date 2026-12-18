USE `weAndMe`;
DROP PROCEDURE IF EXISTS `MessagePollVote`;
DELIMITER $$
CREATE PROCEDURE `MessagePollVote`(
    IN _PollID    INT UNSIGNED,
    IN _UserID    INT UNSIGNED,
    -- A JSON array of OptionIDs: the caller's WHOLE choice now. '[]' takes the vote back.
    IN _OptionIDs VARCHAR(2000)
)
MyProc:BEGIN
    -- DB 50. Vote, change the vote, or take it back -- replaced as a whole, so a
    -- single-choice poll never holds two answers of one person (104223). Every
    -- option must be this poll's (104222); a closed poll takes no votes (104221).
    -- Not metered: a vote is not a message. Set 'poll': who to tell.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE mymsgid    BIGINT UNSIGNED DEFAULT 0;
    DECLARE mymulti    TINYINT DEFAULT 0;
    DECLARE myopen     TINYINT DEFAULT 0;
    DECLARE myconvid   INT UNSIGNED DEFAULT 0;
    DECLARE mydeleted  TINYINT DEFAULT 0;
    DECLARE myhouseid  INT UNSIGNED DEFAULT 0;
    DECLARE mykind     VARCHAR(10) DEFAULT '';
    DECLARE mycleared  BIGINT UNSIGNED DEFAULT 0;
    DECLARE mycount    INT DEFAULT 0;
    DECLARE mybad      INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    SELECT pl.`MessageID`, pl.`IsMultiple`,
           IF(pl.`ClosedAt` IS NULL AND (pl.`CloseAt` IS NULL OR pl.`CloseAt` > UTC_TIMESTAMP()), 1, 0),
           m.`ConversationID`, m.`IsDeleted`
        INTO mymsgid, mymulti, myopen, myconvid, mydeleted
        FROM `MessagePolls` pl
        INNER JOIN `Messages` m ON m.`MessageID` = pl.`MessageID`
        WHERE pl.`PollID` = _PollID LIMIT 1;
    IF myconvid = 0 OR mydeleted = 1 THEN
        SET mycode = 104229;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    CALL `ConversationAccessCheck`(myconvid, _UserID, myhouseid, mykind, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT cm.`ClearedUpToID` INTO mycleared
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = myconvid AND cm.`UserID` = _UserID;
    IF mymsgid <= mycleared THEN
        SET mycode = 104229;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF myopen = 0 THEN
        SET mycode = 104221;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _OptionIDs IS NULL OR JSON_VALID(_OptionIDs) = 0 THEN
        SET mycode = 104222;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpPollChoice;
    CREATE TEMPORARY TABLE tmpPollChoice (`OptionID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpPollChoice (`OptionID`)
        SELECT j.`oid` FROM JSON_TABLE(_OptionIDs, '$[*]' COLUMNS (`oid` INT UNSIGNED PATH '$')) j
        WHERE j.`oid` IS NOT NULL;

    SELECT COUNT(*) INTO mycount FROM tmpPollChoice;
    SELECT COUNT(*) INTO mybad
        FROM tmpPollChoice t
        LEFT JOIN `MessagePollOptions` po ON po.`OptionID` = t.`OptionID` AND po.`PollID` = _PollID
        WHERE po.`OptionID` IS NULL;
    IF mybad > 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpPollChoice;
        SET mycode = 104222;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mymulti = 0 AND mycount > 1 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpPollChoice;
        SET mycode = 104223;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;
    DELETE FROM `MessagePollVotes` WHERE `PollID` = _PollID AND `UserID` = _UserID;
    INSERT INTO `MessagePollVotes` (`OptionID`, `UserID`, `PollID`)
        SELECT t.`OptionID`, _UserID, _PollID FROM tmpPollChoice t;
    DROP TEMPORARY TABLE IF EXISTS tmpPollChoice;
    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'poll' AS _set, _PollID AS `PollID`, mymsgid AS `MessageID`, myconvid AS `ConversationID`,
        (SELECT GROUP_CONCAT(cm2.`UserID` ORDER BY cm2.`UserID`)
           FROM `ConversationMembers` cm2
           INNER JOIN `HouseholdMembers` hm2 ON hm2.`HouseholdID` = myhouseid AND hm2.`UserID` = cm2.`UserID`
          WHERE cm2.`ConversationID` = myconvid) AS `MemberIDs`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
