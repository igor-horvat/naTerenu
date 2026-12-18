USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementWriteCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementWriteCheck`(
    IN  _UserID     INT UNSIGNED,
    IN  _ClubID     INT UNSIGNED,
    IN  _Scope      VARCHAR(10),       -- club | sections | groups
    IN  _SectionIDs JSON,              -- [ids] for 'sections'
    IN  _GroupIDs   JSON,              -- [ids] for 'groups'
    IN  _ToBoard    TINYINT UNSIGNED,
    IN  _Send       TINYINT UNSIGNED,  -- 1 = it is about to be SENT: the status checks too (0 = the picker / the preview)
    OUT _Code       INT,
    OUT _Role       VARCHAR(12)        -- what the author writes as: president | secretary | coach | team_manager
)
MyProc:BEGIN
    -- WHO MAY WRITE TO WHOM (PLAN §4.10 step 1, §2.1; task 19) -- THE ONE RULE, called by ClubAnnouncementCreate (the send AND
    -- the preview) and ClubAnnouncementOptions; its twin is announcementRules.ts mayWrite():
    --   * the PRESIDENT and the SECRETARY: anyone in the club (any scope, any audience);
    --   * a COACH or a TEAM MANAGER (§2.1 "as coach"): Scope 'groups' only, EVERY group a current, active group they coach
    --     (GroupCoaches of an active role), and never the board (117852, a 403);
    --   * the treasurer alone, anybody else: 117851 (a 403); no role in the club at all: 117001.
    -- The targets must be the club's: a section of the club; a group of the CURRENT season, active (117853); a scope with
    -- nothing in it is 117853 too. When _Send = 1: ClubWriteCheck (paused / closed), then ClubSendCheck 'parents' -- an
    -- announcement goes only from an ACTIVE club: NOTHING IN SETUP (117009).
    -- Internal: INTO only, no transaction.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myany TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myn, mygood INT DEFAULT 0;
    SET _Code = 0, _Role = '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myany);
    IF myfound = 0 OR myany = 0 THEN
        SET _Code = 117001; LEAVE MyProc;
    END IF;
    IF mypres = 1 THEN
        SET _Role = 'president';
    ELSEIF mysec = 1 THEN
        SET _Role = 'secretary';
    ELSEIF mycoach = 1 THEN
        SET _Role = 'coach';
    ELSEIF mymgr = 1 THEN
        SET _Role = 'team_manager';
    ELSE
        SET _Code = 117851; LEAVE MyProc;
    END IF;
    IF IFNULL(_Scope, '') NOT IN ('club', 'sections', 'groups') THEN
        SET _Code = 117853; LEAVE MyProc;
    END IF;
    IF _Role IN ('coach', 'team_manager') AND (_Scope <> 'groups' OR IFNULL(_ToBoard, 0) = 1) THEN
        SET _Code = 117852; LEAVE MyProc;
    END IF;
    IF _Scope = 'sections' THEN
        SET myn = IFNULL(JSON_LENGTH(_SectionIDs), 0);
        SELECT COUNT(DISTINCT j.`id`) INTO mygood
            FROM JSON_TABLE(IFNULL(_SectionIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            INNER JOIN `Sections` s ON s.`SectionID` = j.`id` AND s.`ClubID` = _ClubID;
        IF myn = 0 OR mygood <> (SELECT COUNT(DISTINCT j.`id`) FROM JSON_TABLE(IFNULL(_SectionIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j) THEN
            SET _Code = 117853; LEAVE MyProc;
        END IF;
    ELSEIF _Scope = 'groups' THEN
        SET myn = IFNULL(JSON_LENGTH(_GroupIDs), 0);
        SELECT COUNT(DISTINCT j.`id`) INTO mygood
            FROM JSON_TABLE(IFNULL(_GroupIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            INNER JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = _ClubID AND g.`Active` = 1
            INNER JOIN `Seasons` se ON se.`SeasonID` = g.`SeasonID` AND se.`IsCurrent` = 1;
        IF myn = 0 OR mygood <> (SELECT COUNT(DISTINCT j.`id`) FROM JSON_TABLE(IFNULL(_GroupIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j) THEN
            SET _Code = 117853; LEAVE MyProc;
        END IF;
        IF _Role IN ('coach', 'team_manager') THEN
            -- every group must be one the caller coaches now
            IF EXISTS (SELECT 1 FROM JSON_TABLE(IFNULL(_GroupIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
                       WHERE NOT EXISTS (SELECT 1 FROM `GroupCoaches` gc
                                         INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID
                                             AND r.`UserID` = _UserID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')
                                         WHERE gc.`GroupID` = j.`id`)) THEN
                SET _Code = 117852; LEAVE MyProc;
            END IF;
        END IF;
    END IF;
    IF IFNULL(_Send, 0) = 1 THEN
        CALL `ClubWriteCheck`(_ClubID, _Code);
        IF _Code <> 0 THEN
            LEAVE MyProc;
        END IF;
        CALL `ClubSendCheck`(_ClubID, 'parents', _Code);
    END IF;
END $$

DELIMITER ;
