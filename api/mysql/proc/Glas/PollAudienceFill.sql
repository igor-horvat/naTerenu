USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PollAudienceFill`;
DELIMITER $$
CREATE PROCEDURE `PollAudienceFill`(
    IN _ClubID       INT UNSIGNED,
    IN _AuthorUserID INT UNSIGNED,      -- never asked
    IN _Scope        VARCHAR(10),       -- club | sections | groups (PollWriteCheck checked the ids)
    IN _SectionIDs   JSON,
    IN _GroupIDs     JSON,
    IN _ToParents    TINYINT UNSIGNED,
    IN _ToPlayers    TINYINT UNSIGNED,
    IN _ToCoaches    TINYINT UNSIGNED,
    IN _ToBoard      TINYINT UNSIGNED
)
MyProc:BEGIN
    -- WHO A POLL REACHES (PLAN §4.15 step 2, §2.1, §9 question 27; task 24) -- THE ONE RULE of the polls, called by ClubPollCreate
    -- for the preview and the asking; its twin is pollRules.ts pollAudience (glas.db.spec.ts runs both). It is THE ANNOUNCEMENTS'
    -- AUDIENCE (ClubAnnouncementAudienceFill: the scope's members; their guardians; their own accounts; the groups' coaches; the
    -- board; never the author or an erased / inactive account) WITH TWO RULES OF ITS OWN:
    --   * NO HELPERS: pratnja (baka, djed) do not get polls (PLAN §2.1) -- a helper who is ALSO a full guardian of another child
    --     in the scope stays, as that child's parent;
    --   * ACCOUNTS ONLY: the club's typed contacts without an account are dropped (an answer needs an account).
    -- ONE ROW PER ACCOUNT (tmpPollAudience): a mother of two children in the audience is one row, Via naming both -- she answers
    -- once, as herself ("one answer per account").
    --   Kinds   parent | player | coach | board (a SET's order)
    --   Via     [{ MemberID, PersonID, Name, Relation }] -- the members through whom (Home's filter per person); [] for staff
    --   Push    the person's push switch for this club's announcements (ClubAnnouncementPrefs.PushOn; no row = on)
    -- @pollHelpersLeftOut = how many helpers-only accounts the rule dropped (the preview says "pratnja ne dobiva ankete").
    -- Internal: temporary tables only, no transaction, selects nothing.
    CALL `ClubAnnouncementAudienceFill`(_ClubID, _AuthorUserID, _Scope, _SectionIDs, _GroupIDs, _ToParents, _ToPlayers, _ToCoaches, _ToBoard, 0);
    SET @pollHelpersLeftOut = (SELECT COUNT(DISTINCT r.`UserID`) FROM `tmpAnnRaw` r
                               WHERE r.`UserID` > 0 AND r.`Kind` = 'helper'
                                 AND NOT EXISTS (SELECT 1 FROM `tmpAnnAudience` a WHERE a.`UserID` = r.`UserID` AND a.`Kinds` <> 'helper'));
    DELETE FROM `tmpAnnRaw` WHERE `Kind` IN ('helper', 'contact') OR `UserID` = 0;

    DROP TEMPORARY TABLE IF EXISTS `tmpPollAudience`;
    CREATE TEMPORARY TABLE `tmpPollAudience` (
        `UserID`  int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Kinds`   varchar(40) NOT NULL DEFAULT '',
        `Via`     json NULL,
        `Push`    tinyint(1) UNSIGNED NOT NULL DEFAULT 1,
        `LangID`  int(11) UNSIGNED NOT NULL DEFAULT 5
    ) ENGINE=InnoDB;
    INSERT INTO `tmpPollAudience` (`UserID`, `Kinds`)
        SELECT r.`UserID`, GROUP_CONCAT(DISTINCT r.`Kind` ORDER BY FIELD(r.`Kind`, 'parent', 'player', 'coach', 'board') SEPARATOR ',')
        FROM `tmpAnnRaw` r GROUP BY r.`UserID`;
    UPDATE `tmpPollAudience` a
        SET a.`Via` = IFNULL((SELECT JSON_ARRAYAGG(JSON_OBJECT('MemberID', r.`MemberID`, 'PersonID', r.`PersonID`, 'Name', r.`ChildName`,
                                                               'Relation', r.`Relation`))
                              FROM `tmpAnnRaw` r WHERE r.`UserID` = a.`UserID` AND r.`MemberID` > 0), JSON_ARRAY());
    UPDATE `tmpPollAudience` a
        INNER JOIN `Users` u ON u.`UserID` = a.`UserID`
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = a.`UserID` AND p.`ClubID` = _ClubID
        SET a.`Push` = IFNULL(p.`PushOn`, 1), a.`LangID` = IFNULL(u.`LangID`, 5);
END $$

DELIMITER ;
