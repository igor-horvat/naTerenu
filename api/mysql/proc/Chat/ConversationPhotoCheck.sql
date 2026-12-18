USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationPhotoCheck`;
DELIMITER $$
CREATE PROCEDURE `ConversationPhotoCheck`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    -- BEFORE A PICTURE GOES INTO A CONVERSATION (PLAN §4.9 rule 6; task 18): may it, and -- in a conversation with minors
    -- where the club switched photos on -- WHICH CHILDREN HAVE NO "INTERNAL PHOTOS" CONSENT (MemberConsentCheck
    -- 'photos_internal', task 11's one function; never the table read directly). The children are the conversation's:
    -- a group's / parents' conversation = the group's members now who are minors; any other = the minors in it and the
    -- children its guardians are in for. Names only (no birth date, no contact).
    -- Sets: photos { Allowed, HasMinors, ClubAllows, Code }, missing [{ MemberID, Name, Surname }].
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors, myallow, myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE mygroup INT UNSIGNED DEFAULT NULL;
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT k.`MemberID` FROM tmpChatKids k;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mydone = 0;
    SELECT c.`PhotosInMinorsChats` INTO myallow FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    SELECT cv.`GroupID` INTO mygroup FROM `Conversations` cv WHERE cv.`ConversationID` = _ConversationID LIMIT 1;
    SET mydone = 0;
    DROP TEMPORARY TABLE IF EXISTS tmpChatKids;
    CREATE TEMPORARY TABLE tmpChatKids (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY, `Has` TINYINT UNSIGNED NOT NULL DEFAULT 0) ENGINE=MEMORY;
    IF myminors = 1 THEN
        IF mykind IN ('group', 'parents') THEN
            INSERT IGNORE INTO tmpChatKids (`MemberID`)
                SELECT m.`MemberID` FROM `MemberGroups` mg
                INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
                WHERE mg.`GroupID` = mygroup AND mg.`ToDate` IS NULL
                  AND (m.`BirthDate` IS NULL OR m.`BirthDate` > CURDATE() - INTERVAL 18 YEAR);
        ELSE
            INSERT IGNORE INTO tmpChatKids (`MemberID`)
                SELECT cm.`ForMemberID` FROM `ConversationMembers` cm
                WHERE cm.`ConversationID` = _ConversationID AND cm.`LeftAt` IS NULL AND cm.`ForMemberID` IS NOT NULL
                  AND cm.`Standing` IN ('guardian', 'player');
            INSERT IGNORE INTO tmpChatKids (`MemberID`)
                SELECT cv.`ForMemberID` FROM `Conversations` cv WHERE cv.`ConversationID` = _ConversationID AND cv.`ForMemberID` IS NOT NULL;
            DELETE k FROM tmpChatKids k INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID`
                WHERE m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= CURDATE() - INTERVAL 18 YEAR;
        END IF;
        OPEN mycur;
        myloop: LOOP
            FETCH mycur INTO mymember;
            IF mydone = 1 THEN
                LEAVE myloop;
            END IF;
            CALL `MemberConsentCheck`(mymember, 'photos_internal', myhas);
            UPDATE tmpChatKids SET `Has` = myhas WHERE `MemberID` = mymember;
            SET mydone = 0;
        END LOOP;
        CLOSE mycur;
    END IF;
    SELECT 'photos' AS _set,
        IF(myminors = 0 OR IFNULL(myallow, 0) = 1, 1, 0) AS `Allowed`, myminors AS `HasMinors`, IFNULL(myallow, 0) AS `ClubAllows`,
        IF(myminors = 1 AND IFNULL(myallow, 0) = 0, 117810, mywc) AS `Code`;
    SELECT 'missing' AS _set, m.`MemberID`, m.`Name`, m.`Surname`
        FROM tmpChatKids k INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID`
        WHERE k.`Has` = 0 AND IFNULL(myallow, 0) = 1
        ORDER BY m.`Surname`, m.`Name`;
    DROP TEMPORARY TABLE IF EXISTS tmpChatKids;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
