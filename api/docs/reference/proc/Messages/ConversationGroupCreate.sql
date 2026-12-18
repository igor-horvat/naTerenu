USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationGroupCreate`;
DELIMITER $$
CREATE PROCEDURE `ConversationGroupCreate`(
    IN _HouseholdID INT UNSIGNED,
    IN _UserID      INT UNSIGNED,
    IN _Title       VARCHAR(80),
    IN _Emoji       VARCHAR(16),
    -- A JSON array of UserIDs, e.g. '[12,15]'. The caller is added anyway.
    IN _MemberIDs   VARCHAR(2000)
)
MyProc:BEGIN
    -- DB 50. A group of chosen members of the household ("Parents", "Kids and
    -- grandma"). The caller is its admin (CreatedByUserID); every member must be in
    -- the same household (104204) -- never anybody from outside the family.
    --
    -- Not metered: making a group writes no message of the caller's; the 'created'
    -- line is a system line, which the quota does not count. Set 'conversation'.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrollback INT DEFAULT 0;
    DECLARE myrole     INT DEFAULT -1;
    DECLARE mytitle    VARCHAR(80) DEFAULT '';
    DECLARE mycount    INT DEFAULT 0;
    DECLARE mybad      INT DEFAULT 0;
    DECLARE myid       INT UNSIGNED DEFAULT 0;
    DECLARE mymsg      BIGINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET myrollback = 1;

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h
            ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = _UserID
        LIMIT 1;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET mytitle = TRIM(IFNULL(_Title, ''));
    IF mytitle = '' THEN
        SET mycode = 104205;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Two IFs, not one OR: JSON_TYPE on text that is not JSON is an error, and
    -- MySQL does not promise to stop at the first true operand.
    IF _MemberIDs IS NULL OR JSON_VALID(_MemberIDs) = 0 THEN
        SET mycode = 104206;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF JSON_TYPE(_MemberIDs) <> 'ARRAY' THEN
        SET mycode = 104206;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmpGroupAdd;
    CREATE TEMPORARY TABLE tmpGroupAdd (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpGroupAdd (`UserID`)
        SELECT j.`uid` FROM JSON_TABLE(_MemberIDs, '$[*]' COLUMNS (`uid` INT UNSIGNED PATH '$')) j
        WHERE j.`uid` IS NOT NULL AND j.`uid` > 0 AND j.`uid` <> _UserID;

    SELECT COUNT(*) INTO mycount FROM tmpGroupAdd;
    IF mycount = 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpGroupAdd;
        SET mycode = 104206;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT COUNT(*) INTO mybad
        FROM tmpGroupAdd t
        LEFT JOIN `HouseholdMembers` hm ON hm.`HouseholdID` = _HouseholdID AND hm.`UserID` = t.`UserID`
        WHERE hm.`UserID` IS NULL;
    IF mybad > 0 THEN
        DROP TEMPORARY TABLE IF EXISTS tmpGroupAdd;
        SET mycode = 104204;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    START TRANSACTION;

    INSERT INTO `Conversations` (`HouseholdID`, `Kind`, `Title`, `Emoji`, `CreatedByUserID`)
    VALUES (_HouseholdID, 'group', mytitle, LEFT(TRIM(IFNULL(_Emoji, '')), 16), _UserID);
    SET myid = LAST_INSERT_ID();

    INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`) VALUES (myid, _UserID);
    INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`)
        SELECT myid, t.`UserID` FROM tmpGroupAdd t;

    CALL `MessageInsert`(myid, _HouseholdID, _UserID, 'system', 'created', NULL, mymsg);

    DROP TEMPORARY TABLE IF EXISTS tmpGroupAdd;

    IF myrollback = 1 THEN
        ROLLBACK;
        SET mycode = 104210;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;

    SELECT 'conversation' AS _set,
        c.`ConversationID`, c.`HouseholdID`, c.`Kind`, c.`Title`, c.`Emoji`,
        IF(c.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`,
        -- The first 8 characters of the file name (a uuid): a replaced photo is a new URL.
        IFNULL(LEFT(SUBSTRING_INDEX(c.`PhotoS3Key`, '/', -1), 8), '') AS `PhotoVersion`, c.`CreatedByUserID`, c.`LastMessageAt`,
        IFNULL((SELECT GROUP_CONCAT(x.`UserID` ORDER BY x.`UserID`)
                  FROM `ConversationMembers` x
                 WHERE x.`ConversationID` = c.`ConversationID`), '') AS `MemberIDs`
    FROM `Conversations` c WHERE c.`ConversationID` = myid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
