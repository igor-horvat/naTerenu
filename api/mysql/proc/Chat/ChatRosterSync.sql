USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatRosterSync`;
DELIMITER $$
CREATE PROCEDURE `ChatRosterSync`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE ONE ROSTER RULE OF THE CHAT (PLAN §4.9; task 18; chatRules.ts rosterWant / autoGuardians is its twin, and
    -- chat.db.spec.ts runs both on random rosters). Called IN THE SAME CALL by every proc that changes who is in a club's
    -- groups, who guards whom, who holds a role, a group's switches or a birth date (the list: chat.spec.ts) -- inside the
    -- caller's transaction: INTERNAL, NO TRANSACTION, NO RESULT SET. Idempotent: a second call changes nothing.
    --
    --  1. THE SYSTEM CONVERSATIONS exist: a 'group' per active group of the current season (Title = the group's name),
    --     'parents' per such group with minors while ClubGroups.ParentsChat = 1, 'staff' and 'board' per club. One that no
    --     longer fits (the group switched off, last season's, the parents' chat switched off) is CLOSED: read-only, its
    --     members kept; one that fits again opens again.
    --  2. WHO IS IN AN OPEN SYSTEM CONVERSATION is worked out whole and applied (Source 'system'):
    --       group    the group's coaches and team managers (staff), its players WITH AN ACCOUNT -- only from 16, by the
    --                record's birth date (rule 3: under 16 there is no account, so a person row with a UserID is ignored) --,
    --                and the FULL guardians of its minors (a member without a birth date counts as a minor). HELPERS
    --                (pratnja) ARE IN NO CONVERSATION.
    --       parents  the coaches and the guardians of the group's minors
    --       staff    every active club role;  board  the president, the treasurer, the secretary
    --     Whoever joins sees what is said from then on (ClearedUpToID = the newest message); whoever goes is LeftAt.
    --  3. A PERSON KEPT OUT (ChatExclusions, task 21's child-work ban) is in no conversation with minors as staff; first of
    --     all ChildWorkBanGroupsEnforce takes such a person out of every current group with minors (GroupCoaches).
    --  4. Every other row (a custom / player / direct conversation's, a closed system conversation's) stays while its
    --     person keeps the STANDING they were added by: staff = an active club role; player = their own active member
    --     record (16+); parent / guardian = a full guardian of an active member.
    --  5. RULE 2: every OPEN conversation that holds a MINOR WITH AN ACCOUNT (ChatUserMinor's rule: the person's or a
    --     record's birth date) also holds that minor's FULL guardians -- Source 'auto', not removable, cannot leave --, and
    --     a 'player' conversation holds its player's guardians even when the player has no account. An auto row whose child
    --     is no longer there goes.
    --  6. RULE 1: a minor in a custom / player / direct conversation with no guardian of theirs in it is taken out
    --     ('noGuardian'): an adult and a minor are never alone in a conversation.
    --  7. HasMinors (rules 6 and 8): a group / parents conversation of a group with a minor; any other with a guardian
    --     standing in it, a minor in it, or of kind 'player'.
    -- Every add and remove is a ConversationMemberLog row (the minute job chat-roster tells those people's phones).
    -- A club that is requested or closed is left as it is.
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;

    SELECT c.`Status` INTO mystatus FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    IF IFNULL(mystatus, '') IN ('', 'requested', 'closed') THEN
        LEAVE MyProc;
    END IF;
    -- task 21: a person under a CHILD-WORK BAN coaches no group with minors -- also not one that got its first minor just now
    -- (a member moved in, a birth date corrected) or a role that arrived by an invitation or "Nova sezona"
    CALL `ChildWorkBanGroupsEnforce`(_ClubID);

    -- ---- the people -------------------------------------------------------------------------------------------------
    -- the members now in a current, active group (UserID only from 16 by the record: rule 3)
    DROP TEMPORARY TABLE IF EXISTS tmpChatIn;
    CREATE TEMPORARY TABLE tmpChatIn (
        `MemberID` INT UNSIGNED NOT NULL,
        `GroupID`  INT UNSIGNED NOT NULL,
        `UserID`   INT UNSIGNED NULL,
        `Minor`    TINYINT UNSIGNED NOT NULL,
        PRIMARY KEY (`MemberID`, `GroupID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatIn (`MemberID`, `GroupID`, `UserID`, `Minor`)
        SELECT m.`MemberID`, g.`GroupID`,
               IF(m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= CURDATE() - INTERVAL 16 YEAR AND u.`UserID` IS NOT NULL, p.`UserID`, NULL),
               IF(m.`BirthDate` IS NULL OR m.`BirthDate` > CURDATE() - INTERVAL 18 YEAR, 1, 0)
        FROM `MemberGroups` mg
        INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND m.`ClubID` = _ClubID
            AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
        INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` AND g.`ClubID` = _ClubID AND g.`Active` = 1
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        LEFT JOIN `Users` u ON u.`UserID` = p.`UserID` AND u.`DeletedAt` IS NULL
        WHERE mg.`ToDate` IS NULL;

    DROP TEMPORARY TABLE IF EXISTS tmpChatMinorGroups;
    CREATE TEMPORARY TABLE tmpChatMinorGroups (`GroupID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatMinorGroups (`GroupID`) SELECT i.`GroupID` FROM tmpChatIn i WHERE i.`Minor` = 1;

    -- the FULL guardians (never a helper) of every minor member of the club now, in a group or not
    DROP TEMPORARY TABLE IF EXISTS tmpChatGuard;
    CREATE TEMPORARY TABLE tmpChatGuard (
        `MemberID` INT UNSIGNED NOT NULL,
        `UserID`   INT UNSIGNED NOT NULL,
        PRIMARY KEY (`MemberID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatGuard (`MemberID`, `UserID`)
        SELECT m.`MemberID`, gd.`AdultUserID`
        FROM `ClubMembers` m
        INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = m.`PersonID` AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = gd.`AdultUserID` AND u.`DeletedAt` IS NULL
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
          AND (m.`BirthDate` IS NULL OR m.`BirthDate` > CURDATE() - INTERVAL 18 YEAR);

    -- the club's roles; the coaches and team managers of each current group
    DROP TEMPORARY TABLE IF EXISTS tmpChatStaff;
    CREATE TEMPORARY TABLE tmpChatStaff (
        `UserID` INT UNSIGNED NOT NULL PRIMARY KEY,
        `Board`  TINYINT UNSIGNED NOT NULL
    ) ENGINE=MEMORY;
    INSERT INTO tmpChatStaff (`UserID`, `Board`)
        SELECT r.`UserID`, MAX(IF(r.`Role` IN ('president', 'treasurer', 'secretary'), 1, 0))
        FROM `ClubRoles` r
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        WHERE r.`ClubID` = _ClubID AND r.`Active` = 1
        GROUP BY r.`UserID`;
    DROP TEMPORARY TABLE IF EXISTS tmpChatCoach;
    CREATE TEMPORARY TABLE tmpChatCoach (
        `GroupID` INT UNSIGNED NOT NULL,
        `UserID`  INT UNSIGNED NOT NULL,
        PRIMARY KEY (`GroupID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatCoach (`GroupID`, `UserID`)
        SELECT gc.`GroupID`, r.`UserID`
        FROM `GroupCoaches` gc
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID AND r.`Active` = 1
            AND r.`Role` IN ('coach', 'team_manager')
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` AND g.`ClubID` = _ClubID AND g.`Active` = 1
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1;

    -- ---- 1. the system conversations --------------------------------------------------------------------------------
    -- (NOT EXISTS, never INSERT IGNORE: a refused insert would still use up an id at every call)
    INSERT INTO `Conversations` (`ClubID`, `Kind`, `SystemKey`, `GroupID`, `Title`)
        SELECT _ClubID, 'group', CONCAT('group:', g.`GroupID`), g.`GroupID`, LEFT(g.`Name`, 80)
        FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
          AND NOT EXISTS (SELECT 1 FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`SystemKey` = CONCAT('group:', g.`GroupID`));
    INSERT INTO `Conversations` (`ClubID`, `Kind`, `SystemKey`, `GroupID`, `Title`)
        SELECT _ClubID, 'parents', CONCAT('parents:', g.`GroupID`), g.`GroupID`, LEFT(g.`Name`, 80)
        FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1 AND g.`ParentsChat` = 1
          AND g.`GroupID` IN (SELECT mg.`GroupID` FROM tmpChatMinorGroups mg)
          AND NOT EXISTS (SELECT 1 FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`SystemKey` = CONCAT('parents:', g.`GroupID`));
    INSERT INTO `Conversations` (`ClubID`, `Kind`, `SystemKey`, `Title`)
        SELECT _ClubID, 'staff', 'staff', '' FROM DUAL
        WHERE NOT EXISTS (SELECT 1 FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`SystemKey` = 'staff');
    INSERT INTO `Conversations` (`ClubID`, `Kind`, `SystemKey`, `Title`)
        SELECT _ClubID, 'board', 'board', '' FROM DUAL
        WHERE NOT EXISTS (SELECT 1 FROM `Conversations` c WHERE c.`ClubID` = _ClubID AND c.`SystemKey` = 'board');
    UPDATE `Conversations` c INNER JOIN `ClubGroups` g ON g.`GroupID` = c.`GroupID`
        SET c.`Title` = LEFT(g.`Name`, 80)
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('group', 'parents') AND c.`Title` <> LEFT(g.`Name`, 80);

    -- the system conversations that are open now
    DROP TEMPORARY TABLE IF EXISTS tmpChatLive;
    CREATE TEMPORARY TABLE tmpChatLive (`ConversationID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO tmpChatLive (`ConversationID`)
        SELECT c.`ConversationID`
        FROM `Conversations` c
        LEFT JOIN `ClubGroups` g ON g.`GroupID` = c.`GroupID` AND g.`ClubID` = _ClubID AND g.`Active` = 1
        LEFT JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE c.`ClubID` = _ClubID
          AND (c.`Kind` IN ('staff', 'board')
               OR (c.`Kind` = 'group' AND s.`SeasonID` IS NOT NULL)
               OR (c.`Kind` = 'parents' AND s.`SeasonID` IS NOT NULL AND g.`ParentsChat` = 1
                   AND c.`GroupID` IN (SELECT mg.`GroupID` FROM tmpChatMinorGroups mg)));
    UPDATE `Conversations` c SET c.`ClosedAt` = NULL, c.`ClosedReason` = ''
        WHERE c.`ClubID` = _ClubID AND c.`ClosedAt` IS NOT NULL AND c.`Kind` IN ('group', 'parents', 'staff', 'board')
          AND c.`ConversationID` IN (SELECT l.`ConversationID` FROM tmpChatLive l);
    UPDATE `Conversations` c SET c.`ClosedAt` = NOW(), c.`ClosedReason` = IF(c.`Kind` = 'parents', 'parentsOff', 'groupOff')
        WHERE c.`ClubID` = _ClubID AND c.`ClosedAt` IS NULL AND c.`Kind` IN ('group', 'parents')
          AND c.`ConversationID` NOT IN (SELECT l.`ConversationID` FROM tmpChatLive l);
    UPDATE `Conversations` c SET c.`HasMinors` = IF(c.`GroupID` IN (SELECT mg.`GroupID` FROM tmpChatMinorGroups mg), 1, 0)
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('group', 'parents') AND c.`ClosedAt` IS NULL;

    -- ---- 2. who is in an open system conversation -------------------------------------------------------------------
    -- staff first: INSERT IGNORE keeps the first reason, so a coach who is also a parent there is in as staff
    DROP TEMPORARY TABLE IF EXISTS tmpChatWant;
    CREATE TEMPORARY TABLE tmpChatWant (
        `ConversationID` INT UNSIGNED NOT NULL,
        `UserID`         INT UNSIGNED NOT NULL,
        `Standing`       VARCHAR(10) NOT NULL,
        `ForMemberID`    INT UNSIGNED NULL,
        PRIMARY KEY (`ConversationID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatWant (`ConversationID`, `UserID`, `Standing`, `ForMemberID`)
        SELECT c.`ConversationID`, k.`UserID`, 'staff', NULL
        FROM `Conversations` c INNER JOIN tmpChatCoach k ON k.`GroupID` = c.`GroupID`
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('group', 'parents') AND c.`ClosedAt` IS NULL;
    INSERT IGNORE INTO tmpChatWant (`ConversationID`, `UserID`, `Standing`, `ForMemberID`)
        SELECT c.`ConversationID`, st.`UserID`, 'staff', NULL
        FROM `Conversations` c INNER JOIN tmpChatStaff st ON (c.`Kind` = 'staff' OR st.`Board` = 1)
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('staff', 'board');
    INSERT IGNORE INTO tmpChatWant (`ConversationID`, `UserID`, `Standing`, `ForMemberID`)
        SELECT c.`ConversationID`, i.`UserID`, 'player', MIN(i.`MemberID`)
        FROM `Conversations` c INNER JOIN tmpChatIn i ON i.`GroupID` = c.`GroupID` AND i.`UserID` IS NOT NULL
        WHERE c.`ClubID` = _ClubID AND c.`Kind` = 'group' AND c.`ClosedAt` IS NULL
        GROUP BY c.`ConversationID`, i.`UserID`;
    INSERT IGNORE INTO tmpChatWant (`ConversationID`, `UserID`, `Standing`, `ForMemberID`)
        SELECT c.`ConversationID`, gd.`UserID`, 'guardian', MIN(i.`MemberID`)
        FROM `Conversations` c
        INNER JOIN tmpChatIn i ON i.`GroupID` = c.`GroupID` AND i.`Minor` = 1
        INNER JOIN tmpChatGuard gd ON gd.`MemberID` = i.`MemberID`
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('group', 'parents') AND c.`ClosedAt` IS NULL
        GROUP BY c.`ConversationID`, gd.`UserID`;
    -- 3. kept out of the conversations with minors as staff (task 21)
    DELETE w FROM tmpChatWant w
        INNER JOIN `Conversations` c ON c.`ConversationID` = w.`ConversationID` AND c.`HasMinors` = 1
        INNER JOIN `ChatExclusions` x ON x.`ClubID` = _ClubID AND x.`UserID` = w.`UserID` AND x.`LiftedAt` IS NULL
        WHERE w.`Standing` = 'staff';

    -- out of an open system conversation (logged first, then marked)
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT cm.`ConversationID`, _ClubID, cm.`UserID`, 'removed', 'roster'
        FROM `ConversationMembers` cm INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID`
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('group', 'parents', 'staff', 'board') AND c.`ClosedAt` IS NULL
          AND cm.`LeftAt` IS NULL AND cm.`Source` = 'system'
          AND NOT EXISTS (SELECT 1 FROM tmpChatWant w WHERE w.`ConversationID` = cm.`ConversationID` AND w.`UserID` = cm.`UserID`);
    UPDATE `ConversationMembers` cm INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID`
        SET cm.`LeftAt` = NOW(), cm.`LeftReason` = 'roster'
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('group', 'parents', 'staff', 'board') AND c.`ClosedAt` IS NULL
          AND cm.`LeftAt` IS NULL AND cm.`Source` = 'system'
          AND NOT EXISTS (SELECT 1 FROM tmpChatWant w WHERE w.`ConversationID` = cm.`ConversationID` AND w.`UserID` = cm.`UserID`);
    -- who stays: the reason as it is now
    UPDATE `ConversationMembers` cm INNER JOIN tmpChatWant w ON w.`ConversationID` = cm.`ConversationID` AND w.`UserID` = cm.`UserID`
        SET cm.`Standing` = w.`Standing`, cm.`ForMemberID` = w.`ForMemberID`, cm.`Source` = 'system'
        WHERE cm.`LeftAt` IS NULL
          AND (cm.`Standing` <> w.`Standing` OR NOT (cm.`ForMemberID` <=> w.`ForMemberID`) OR cm.`Source` <> 'system');
    -- in: logged; an old row opened again or a new one -- the history from now on
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT w.`ConversationID`, _ClubID, w.`UserID`, 'added', 'roster'
        FROM tmpChatWant w
        WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` cm
                           WHERE cm.`ConversationID` = w.`ConversationID` AND cm.`UserID` = w.`UserID` AND cm.`LeftAt` IS NULL);
    UPDATE `ConversationMembers` cm INNER JOIN tmpChatWant w ON w.`ConversationID` = cm.`ConversationID` AND w.`UserID` = cm.`UserID`
        SET cm.`LeftAt` = NULL, cm.`LeftReason` = '', cm.`JoinedAt` = NOW(), cm.`HiddenAt` = NULL,
            cm.`Standing` = w.`Standing`, cm.`Source` = 'system', cm.`ForMemberID` = w.`ForMemberID`,
            cm.`ClearedUpToID` = (SELECT IFNULL(MAX(m.`MessageID`), 0) FROM `Messages` m WHERE m.`ConversationID` = cm.`ConversationID`),
            cm.`LastReadMessageID` = (SELECT IFNULL(MAX(m2.`MessageID`), 0) FROM `Messages` m2 WHERE m2.`ConversationID` = cm.`ConversationID`)
        WHERE cm.`LeftAt` IS NOT NULL;
    INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`, `ForMemberID`, `ClearedUpToID`, `LastReadMessageID`)
        SELECT w.`ConversationID`, w.`UserID`, w.`Standing`, 'system', w.`ForMemberID`,
               IFNULL((SELECT MAX(m.`MessageID`) FROM `Messages` m WHERE m.`ConversationID` = w.`ConversationID`), 0),
               IFNULL((SELECT MAX(m2.`MessageID`) FROM `Messages` m2 WHERE m2.`ConversationID` = w.`ConversationID`), 0)
        FROM tmpChatWant w
        WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` cm WHERE cm.`ConversationID` = w.`ConversationID` AND cm.`UserID` = w.`UserID`);

    -- ---- 4. the standing of everybody else ----------------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS tmpChatStand;
    CREATE TEMPORARY TABLE tmpChatStand (
        `UserID` INT UNSIGNED NOT NULL PRIMARY KEY,
        `Staff`  TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Player` TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Parent` TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    INSERT INTO tmpChatStand (`UserID`, `Staff`) SELECT st.`UserID`, 1 FROM tmpChatStaff st;
    INSERT INTO tmpChatStand (`UserID`, `Player`)
        SELECT DISTINCT p.`UserID`, 1
        FROM `ClubMembers` m
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL
        INNER JOIN `Users` u ON u.`UserID` = p.`UserID` AND u.`DeletedAt` IS NULL
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
          AND m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= CURDATE() - INTERVAL 16 YEAR
        ON DUPLICATE KEY UPDATE `Player` = 1;
    INSERT INTO tmpChatStand (`UserID`, `Parent`)
        SELECT DISTINCT gd.`AdultUserID`, 1
        FROM `ClubMembers` m
        INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = m.`PersonID` AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = gd.`AdultUserID` AND u.`DeletedAt` IS NULL
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
        ON DUPLICATE KEY UPDATE `Parent` = 1;
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT cm.`ConversationID`, _ClubID, cm.`UserID`, 'removed', 'standing'
        FROM `ConversationMembers` cm
        INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID` AND c.`ClubID` = _ClubID
        LEFT JOIN tmpChatStand s ON s.`UserID` = cm.`UserID`
        WHERE cm.`LeftAt` IS NULL AND cm.`Source` IN ('picked', 'system')
          AND NOT (c.`Kind` IN ('group', 'parents', 'staff', 'board') AND c.`ClosedAt` IS NULL)
          AND NOT ((cm.`Standing` = 'staff' AND IFNULL(s.`Staff`, 0) = 1)
                OR (cm.`Standing` = 'player' AND IFNULL(s.`Player`, 0) = 1)
                OR (cm.`Standing` IN ('parent', 'guardian') AND IFNULL(s.`Parent`, 0) = 1));
    UPDATE `ConversationMembers` cm
        INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID` AND c.`ClubID` = _ClubID
        LEFT JOIN tmpChatStand s ON s.`UserID` = cm.`UserID`
        SET cm.`LeftAt` = NOW(), cm.`LeftReason` = 'standing'
        WHERE cm.`LeftAt` IS NULL AND cm.`Source` IN ('picked', 'system')
          AND NOT (c.`Kind` IN ('group', 'parents', 'staff', 'board') AND c.`ClosedAt` IS NULL)
          AND NOT ((cm.`Standing` = 'staff' AND IFNULL(s.`Staff`, 0) = 1)
                OR (cm.`Standing` = 'player' AND IFNULL(s.`Player`, 0) = 1)
                OR (cm.`Standing` IN ('parent', 'guardian') AND IFNULL(s.`Parent`, 0) = 1));
    -- 3 again, for the conversations people made: kept out as staff where there are minors
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT cm.`ConversationID`, _ClubID, cm.`UserID`, 'removed', 'excluded'
        FROM `ConversationMembers` cm
        INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID` AND c.`ClubID` = _ClubID AND c.`HasMinors` = 1
        INNER JOIN `ChatExclusions` x ON x.`ClubID` = _ClubID AND x.`UserID` = cm.`UserID` AND x.`LiftedAt` IS NULL
        WHERE cm.`LeftAt` IS NULL AND cm.`Standing` = 'staff';
    UPDATE `ConversationMembers` cm
        INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID` AND c.`ClubID` = _ClubID AND c.`HasMinors` = 1
        INNER JOIN `ChatExclusions` x ON x.`ClubID` = _ClubID AND x.`UserID` = cm.`UserID` AND x.`LiftedAt` IS NULL
        SET cm.`LeftAt` = NOW(), cm.`LeftReason` = 'excluded'
        WHERE cm.`LeftAt` IS NULL AND cm.`Standing` = 'staff';

    -- ---- 5. rule 2: the guardians of every minor in an open conversation ----------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS tmpChatMinorIn;
    CREATE TEMPORARY TABLE tmpChatMinorIn (
        `ConversationID` INT UNSIGNED NOT NULL,
        `UserID`         INT UNSIGNED NOT NULL,
        `PersonID`       INT UNSIGNED NOT NULL,
        `MemberID`       INT UNSIGNED NULL,
        PRIMARY KEY (`ConversationID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatMinorIn (`ConversationID`, `UserID`, `PersonID`, `MemberID`)
        SELECT cm.`ConversationID`, cm.`UserID`, p.`PersonID`,
               (SELECT MIN(m2.`MemberID`) FROM `ClubMembers` m2 WHERE m2.`PersonID` = p.`PersonID` AND m2.`ClubID` = _ClubID)
        FROM `ConversationMembers` cm
        INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID` AND c.`ClubID` = _ClubID AND c.`ClosedAt` IS NULL
        INNER JOIN `Persons` p ON p.`UserID` = cm.`UserID`
        WHERE cm.`LeftAt` IS NULL
          AND (p.`BirthDate` > CURDATE() - INTERVAL 18 YEAR
               OR EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`PersonID` = p.`PersonID` AND m.`BirthDate` > CURDATE() - INTERVAL 18 YEAR));
    DROP TEMPORARY TABLE IF EXISTS tmpChatAuto;
    CREATE TEMPORARY TABLE tmpChatAuto (
        `ConversationID` INT UNSIGNED NOT NULL,
        `UserID`         INT UNSIGNED NOT NULL,
        `ForMemberID`    INT UNSIGNED NULL,
        PRIMARY KEY (`ConversationID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatAuto (`ConversationID`, `UserID`, `ForMemberID`)
        SELECT mi.`ConversationID`, gd.`AdultUserID`, mi.`MemberID`
        FROM tmpChatMinorIn mi
        INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = mi.`PersonID` AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = gd.`AdultUserID` AND u.`DeletedAt` IS NULL
        WHERE gd.`AdultUserID` <> mi.`UserID`;
    INSERT IGNORE INTO tmpChatAuto (`ConversationID`, `UserID`, `ForMemberID`)
        SELECT c.`ConversationID`, gd.`AdultUserID`, c.`ForMemberID`
        FROM `Conversations` c
        INNER JOIN `ClubMembers` m ON m.`MemberID` = c.`ForMemberID` AND m.`ClubID` = _ClubID
            AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
        INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = m.`PersonID` AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = gd.`AdultUserID` AND u.`DeletedAt` IS NULL
        WHERE c.`ClubID` = _ClubID AND c.`Kind` = 'player' AND c.`ClosedAt` IS NULL;
    -- an auto row whose child is no longer there goes
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT cm.`ConversationID`, _ClubID, cm.`UserID`, 'removed', 'guardianOfMinor'
        FROM `ConversationMembers` cm
        INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID` AND c.`ClubID` = _ClubID AND c.`ClosedAt` IS NULL
        WHERE cm.`LeftAt` IS NULL AND cm.`Source` = 'auto'
          AND NOT EXISTS (SELECT 1 FROM tmpChatAuto a WHERE a.`ConversationID` = cm.`ConversationID` AND a.`UserID` = cm.`UserID`);
    UPDATE `ConversationMembers` cm
        INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID` AND c.`ClubID` = _ClubID AND c.`ClosedAt` IS NULL
        SET cm.`LeftAt` = NOW(), cm.`LeftReason` = 'guardianOfMinor'
        WHERE cm.`LeftAt` IS NULL AND cm.`Source` = 'auto'
          AND NOT EXISTS (SELECT 1 FROM tmpChatAuto a WHERE a.`ConversationID` = cm.`ConversationID` AND a.`UserID` = cm.`UserID`);
    -- a guardian already in as somebody picked becomes not removable
    UPDATE `ConversationMembers` cm INNER JOIN tmpChatAuto a ON a.`ConversationID` = cm.`ConversationID` AND a.`UserID` = cm.`UserID`
        SET cm.`Source` = 'auto', cm.`Standing` = 'guardian', cm.`ForMemberID` = a.`ForMemberID`
        WHERE cm.`LeftAt` IS NULL AND cm.`Source` = 'picked';
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT a.`ConversationID`, _ClubID, a.`UserID`, 'added', 'guardianOfMinor'
        FROM tmpChatAuto a
        WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` cm
                           WHERE cm.`ConversationID` = a.`ConversationID` AND cm.`UserID` = a.`UserID` AND cm.`LeftAt` IS NULL);
    UPDATE `ConversationMembers` cm INNER JOIN tmpChatAuto a ON a.`ConversationID` = cm.`ConversationID` AND a.`UserID` = cm.`UserID`
        SET cm.`LeftAt` = NULL, cm.`LeftReason` = '', cm.`JoinedAt` = NOW(), cm.`HiddenAt` = NULL,
            cm.`Standing` = 'guardian', cm.`Source` = 'auto', cm.`ForMemberID` = a.`ForMemberID`,
            cm.`ClearedUpToID` = (SELECT IFNULL(MAX(m.`MessageID`), 0) FROM `Messages` m WHERE m.`ConversationID` = cm.`ConversationID`),
            cm.`LastReadMessageID` = (SELECT IFNULL(MAX(m2.`MessageID`), 0) FROM `Messages` m2 WHERE m2.`ConversationID` = cm.`ConversationID`)
        WHERE cm.`LeftAt` IS NOT NULL;
    INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`, `ForMemberID`, `ClearedUpToID`, `LastReadMessageID`)
        SELECT a.`ConversationID`, a.`UserID`, 'guardian', 'auto', a.`ForMemberID`,
               IFNULL((SELECT MAX(m.`MessageID`) FROM `Messages` m WHERE m.`ConversationID` = a.`ConversationID`), 0),
               IFNULL((SELECT MAX(m2.`MessageID`) FROM `Messages` m2 WHERE m2.`ConversationID` = a.`ConversationID`), 0)
        FROM tmpChatAuto a
        WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` cm WHERE cm.`ConversationID` = a.`ConversationID` AND cm.`UserID` = a.`UserID`);

    -- ---- 6. rule 1: no minor alone with adults who are not their guardians -------------------------------------------
    -- (worked out into a temporary table first: MySQL updates no table it reads in the same statement)
    DROP TEMPORARY TABLE IF EXISTS tmpChatNoGuard;
    CREATE TEMPORARY TABLE tmpChatNoGuard (
        `ConversationID` INT UNSIGNED NOT NULL,
        `UserID`         INT UNSIGNED NOT NULL,
        PRIMARY KEY (`ConversationID`, `UserID`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO tmpChatNoGuard (`ConversationID`, `UserID`)
        SELECT mi.`ConversationID`, mi.`UserID`
        FROM tmpChatMinorIn mi
        INNER JOIN `Conversations` c ON c.`ConversationID` = mi.`ConversationID` AND c.`Kind` IN ('custom', 'player', 'direct')
        WHERE NOT EXISTS (SELECT 1 FROM `ConversationMembers` g2
                           INNER JOIN `Guardians` gd ON gd.`AdultUserID` = g2.`UserID` AND gd.`ChildPersonID` = mi.`PersonID`
                               AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
                           WHERE g2.`ConversationID` = mi.`ConversationID` AND g2.`LeftAt` IS NULL);
    INSERT INTO `ConversationMemberLog` (`ConversationID`, `ClubID`, `UserID`, `Change`, `Reason`)
        SELECT n.`ConversationID`, _ClubID, n.`UserID`, 'removed', 'noGuardian' FROM tmpChatNoGuard n;
    UPDATE `ConversationMembers` cm INNER JOIN tmpChatNoGuard n ON n.`ConversationID` = cm.`ConversationID` AND n.`UserID` = cm.`UserID`
        SET cm.`LeftAt` = NOW(), cm.`LeftReason` = 'noGuardian'
        WHERE cm.`LeftAt` IS NULL;

    -- ---- 7. HasMinors of the other kinds --------------------------------------------------------------------------------
    UPDATE `Conversations` c
        SET c.`HasMinors` = IF(c.`Kind` = 'player'
                OR EXISTS (SELECT 1 FROM `ConversationMembers` cm WHERE cm.`ConversationID` = c.`ConversationID` AND cm.`LeftAt` IS NULL AND cm.`Standing` = 'guardian')
                OR c.`ConversationID` IN (SELECT mi.`ConversationID` FROM tmpChatMinorIn mi), 1, 0)
        WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('staff', 'board', 'custom', 'player', 'direct') AND c.`ClosedAt` IS NULL;

    DROP TEMPORARY TABLE IF EXISTS tmpChatIn;
    DROP TEMPORARY TABLE IF EXISTS tmpChatMinorGroups;
    DROP TEMPORARY TABLE IF EXISTS tmpChatGuard;
    DROP TEMPORARY TABLE IF EXISTS tmpChatStaff;
    DROP TEMPORARY TABLE IF EXISTS tmpChatCoach;
    DROP TEMPORARY TABLE IF EXISTS tmpChatLive;
    DROP TEMPORARY TABLE IF EXISTS tmpChatWant;
    DROP TEMPORARY TABLE IF EXISTS tmpChatStand;
    DROP TEMPORARY TABLE IF EXISTS tmpChatMinorIn;
    DROP TEMPORARY TABLE IF EXISTS tmpChatAuto;
    DROP TEMPORARY TABLE IF EXISTS tmpChatNoGuard;
END $$

DELIMITER ;
