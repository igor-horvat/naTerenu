USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementAudienceFill`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementAudienceFill`(
    IN _ClubID       INT UNSIGNED,
    IN _AuthorUserID INT UNSIGNED,      -- never told
    IN _Scope        VARCHAR(10),       -- club | sections | groups (ClubAnnouncementWriteCheck checked the ids)
    IN _SectionIDs   JSON,
    IN _GroupIDs     JSON,
    IN _ToParents    TINYINT UNSIGNED,
    IN _ToPlayers    TINYINT UNSIGNED,
    IN _ToCoaches    TINYINT UNSIGNED,
    IN _ToBoard      TINYINT UNSIGNED,
    IN _Important    TINYINT UNSIGNED
)
MyProc:BEGIN
    -- THE ONE AUDIENCE RULE (PLAN §4.10 steps 1-2; task 19): who an announcement reaches, and how. The send and the preview
    -- both call it (ClubAnnouncementCreate _Apply 1 / 0); its twin is announcementRules.ts resolveAudience(), and
    -- announcements.db.spec.ts runs the two against each other on the local database.
    --   THE SCOPE'S MEMBERS (tmpAnnMembers): 'club' = every member who has not left; 'sections' / 'groups' = the members now
    --     in one of the scope's groups (an open MemberGroups stay; groups of the CURRENT season, active -- tmpAnnGroups), not
    --     left.
    --   THE AUDIENCE (tmpAnnRaw, one row per person, kind and member):
    --     ToParents  every ACTIVE guardian link of those members: Level full = 'parent', helper = 'helper' (pratnja gets the
    --                announcements of their child's groups: PLAN §2.1); and the CONTACTS the club typed on those records
    --                (MemberContacts, not 'self') with an e-mail that NO account has -- once per address ('contact')
    --     ToPlayers  the members' OWN accounts ('player'; an account exists from 16), and their 'self' contacts with no account
    --     ToCoaches  the active coach / team-manager roles of the scope's groups (every one of the club for 'club')
    --     ToBoard    the active president / treasurer / secretary roles
    --   never the author; never an erased or inactive account.
    --   HOW (tmpAnnAudience, one row per account or contact): Push = the person's switch for this club
    --     (ClubAnnouncementPrefs.PushOn; no row = on); MailState = noEmail (no address) | queued | off -- QUEUED WHEN THE
    --     MAIL SWITCH IS ON OR THE ANNOUNCEMENT IS IMPORTANT (important ones always go by mail); a contact: queued.
    -- Internal: temporary tables only, no transaction, selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnGroups`;
    CREATE TEMPORARY TABLE `tmpAnnGroups` (`GroupID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpAnnGroups` (`GroupID`)
        SELECT g.`GroupID` FROM `ClubGroups` g
        INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID` AND se.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
          AND (_Scope = 'club'
               OR (_Scope = 'sections' AND g.`SectionID` IN (SELECT j.`id` FROM JSON_TABLE(IFNULL(_SectionIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j))
               OR (_Scope = 'groups' AND g.`GroupID` IN (SELECT j.`id` FROM JSON_TABLE(IFNULL(_GroupIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j)));

    DROP TEMPORARY TABLE IF EXISTS `tmpAnnMembers`;
    CREATE TEMPORARY TABLE `tmpAnnMembers` (
        `MemberID`  int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `PersonID`  int(11) UNSIGNED NOT NULL DEFAULT 0,
        `FullName`  varchar(101) NOT NULL DEFAULT ''
    ) ENGINE=MEMORY;
    IF _Scope = 'club' THEN
        INSERT INTO `tmpAnnMembers` (`MemberID`, `PersonID`, `FullName`)
            SELECT m.`MemberID`, IFNULL(m.`PersonID`, 0), LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101)
            FROM `ClubMembers` m
            WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    ELSE
        INSERT IGNORE INTO `tmpAnnMembers` (`MemberID`, `PersonID`, `FullName`)
            SELECT m.`MemberID`, IFNULL(m.`PersonID`, 0), LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101)
            FROM `MemberGroups` mg
            INNER JOIN `tmpAnnGroups` t ON t.`GroupID` = mg.`GroupID`
            INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND m.`ClubID` = _ClubID
                AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
            WHERE mg.`ToDate` IS NULL;
    END IF;

    DROP TEMPORARY TABLE IF EXISTS `tmpAnnRaw`;
    CREATE TEMPORARY TABLE `tmpAnnRaw` (
        `UserID`     int(11) UNSIGNED NOT NULL DEFAULT 0,
        `ContactID`  int(11) UNSIGNED NOT NULL DEFAULT 0,
        `Kind`       varchar(8) NOT NULL,
        `MemberID`   int(11) UNSIGNED NOT NULL DEFAULT 0,
        `PersonID`   int(11) UNSIGNED NOT NULL DEFAULT 0,
        `ChildName`  varchar(101) NOT NULL DEFAULT '',
        `Relation`   varchar(16) NOT NULL DEFAULT '',
        PRIMARY KEY (`UserID`, `ContactID`, `Kind`, `MemberID`)
    ) ENGINE=MEMORY;
    IF IFNULL(_ToParents, 0) = 1 THEN
        INSERT IGNORE INTO `tmpAnnRaw` (`UserID`, `Kind`, `MemberID`, `PersonID`, `ChildName`, `Relation`)
            SELECT g.`AdultUserID`, IF(g.`Level` = 'full', 'parent', 'helper'), m.`MemberID`, m.`PersonID`, m.`FullName`, g.`Relation`
            FROM `tmpAnnMembers` m
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL
            WHERE m.`PersonID` > 0;
    END IF;
    IF IFNULL(_ToPlayers, 0) = 1 THEN
        INSERT IGNORE INTO `tmpAnnRaw` (`UserID`, `Kind`, `MemberID`, `PersonID`, `ChildName`, `Relation`)
            SELECT p.`UserID`, 'player', m.`MemberID`, m.`PersonID`, m.`FullName`, 'self'
            FROM `tmpAnnMembers` m
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL
            WHERE m.`PersonID` > 0;
    END IF;
    IF IFNULL(_ToCoaches, 0) = 1 THEN
        IF _Scope = 'club' THEN
            INSERT IGNORE INTO `tmpAnnRaw` (`UserID`, `Kind`)
                SELECT DISTINCT r.`UserID`, 'coach' FROM `ClubRoles` r
                WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager');
        ELSE
            INSERT IGNORE INTO `tmpAnnRaw` (`UserID`, `Kind`)
                SELECT DISTINCT r.`UserID`, 'coach' FROM `GroupCoaches` gc
                INNER JOIN `tmpAnnGroups` t ON t.`GroupID` = gc.`GroupID`
                INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID AND r.`Active` = 1
                    AND r.`Role` IN ('coach', 'team_manager');
        END IF;
    END IF;
    IF IFNULL(_ToBoard, 0) = 1 THEN
        INSERT IGNORE INTO `tmpAnnRaw` (`UserID`, `Kind`)
            SELECT DISTINCT r.`UserID`, 'board' FROM `ClubRoles` r
            WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('president', 'treasurer', 'secretary');
    END IF;
    -- the club's typed contacts with no account anywhere: one row per ADDRESS (its lowest ContactID), every child it is on
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnContacts`;
    CREATE TEMPORARY TABLE `tmpAnnContacts` (
        `ContactID`  int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Email`      varchar(100) NOT NULL,
        `MemberID`   int(11) UNSIGNED NOT NULL,
        `PersonID`   int(11) UNSIGNED NOT NULL DEFAULT 0,
        `ChildName`  varchar(101) NOT NULL DEFAULT '',
        `Relation`   varchar(16) NOT NULL DEFAULT ''
    ) ENGINE=MEMORY;
    INSERT INTO `tmpAnnContacts` (`ContactID`, `Email`, `MemberID`, `PersonID`, `ChildName`, `Relation`)
        SELECT c.`ContactID`, LOWER(TRIM(c.`Email`)), m.`MemberID`, m.`PersonID`, m.`FullName`, c.`Relation`
        FROM `tmpAnnMembers` m
        INNER JOIN `MemberContacts` c ON c.`MemberID` = m.`MemberID`
        WHERE c.`UserID` IS NULL AND TRIM(c.`Email`) <> ''
          AND ((IFNULL(_ToParents, 0) = 1 AND c.`Relation` <> 'self') OR (IFNULL(_ToPlayers, 0) = 1 AND c.`Relation` = 'self'))
          AND NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`Email` = TRIM(c.`Email`));
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnContactFirst`;
    CREATE TEMPORARY TABLE `tmpAnnContactFirst` (`Email` varchar(100) NOT NULL PRIMARY KEY, `ContactID` int(11) UNSIGNED NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpAnnContactFirst` (`Email`, `ContactID`) SELECT c.`Email`, MIN(c.`ContactID`) FROM `tmpAnnContacts` c GROUP BY c.`Email`;
    INSERT IGNORE INTO `tmpAnnRaw` (`ContactID`, `Kind`, `MemberID`, `PersonID`, `ChildName`, `Relation`)
        SELECT f.`ContactID`, 'contact', c.`MemberID`, c.`PersonID`, c.`ChildName`, c.`Relation`
        FROM `tmpAnnContacts` c INNER JOIN `tmpAnnContactFirst` f ON f.`Email` = c.`Email`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnContactFirst`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnContacts`;
    -- never the author, never an erased or inactive account
    DELETE r FROM `tmpAnnRaw` r
        LEFT JOIN `Users` u ON u.`UserID` = r.`UserID`
        WHERE r.`UserID` > 0 AND (r.`UserID` = IFNULL(_AuthorUserID, 0) OR u.`UserID` IS NULL OR u.`DeletedAt` IS NOT NULL OR u.`Activity` <> 1);

    DROP TEMPORARY TABLE IF EXISTS `tmpAnnAudience`;
    CREATE TEMPORARY TABLE `tmpAnnAudience` (
        `UserID`     int(11) UNSIGNED NOT NULL DEFAULT 0,
        `ContactID`  int(11) UNSIGNED NOT NULL DEFAULT 0,
        `Kinds`      varchar(60) NOT NULL DEFAULT '',
        `Via`        json NULL,
        `Push`       tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `MailState`  varchar(8) NOT NULL DEFAULT 'noEmail',
        PRIMARY KEY (`UserID`, `ContactID`)
    ) ENGINE=InnoDB;
    INSERT INTO `tmpAnnAudience` (`UserID`, `ContactID`, `Kinds`)
        SELECT r.`UserID`, r.`ContactID`,
               GROUP_CONCAT(DISTINCT r.`Kind` ORDER BY FIELD(r.`Kind`, 'parent', 'helper', 'player', 'coach', 'board', 'contact') SEPARATOR ',')
        FROM `tmpAnnRaw` r GROUP BY r.`UserID`, r.`ContactID`;
    UPDATE `tmpAnnAudience` a
        SET a.`Via` = (SELECT JSON_ARRAYAGG(JSON_OBJECT('MemberID', r.`MemberID`, 'PersonID', r.`PersonID`, 'Name', r.`ChildName`,
                                                        'Relation', r.`Relation`))
                       FROM `tmpAnnRaw` r WHERE r.`UserID` = a.`UserID` AND r.`ContactID` = a.`ContactID` AND r.`MemberID` > 0);
    UPDATE `tmpAnnAudience` a
        INNER JOIN `Users` u ON u.`UserID` = a.`UserID`
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = a.`UserID` AND p.`ClubID` = _ClubID
        SET a.`Push` = IFNULL(p.`PushOn`, 1),
            a.`MailState` = IF(TRIM(IFNULL(u.`Email`, '')) = '', 'noEmail',
                               IF(IFNULL(_Important, 0) = 1 OR IFNULL(p.`EmailOn`, 1) = 1, 'queued', 'off'))
        WHERE a.`UserID` > 0;
    UPDATE `tmpAnnAudience` a SET a.`Push` = 0, a.`MailState` = 'queued' WHERE a.`ContactID` > 0;
END $$

DELIMITER ;
