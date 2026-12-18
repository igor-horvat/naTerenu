USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementsList`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Q      VARCHAR(60),       -- in the title ('' = all)
    IN _Limit  INT UNSIGNED,      -- 1..200
    IN _Offset INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S ANNOUNCEMENTS FOR THOSE WHO WRITE THEM (srv "Obavijesti"; the app's "Klub" ☰ › Obavijesti; task 19): the
    -- president and the secretary EVERY one of the club; a coach / team manager THE ONES THEY WROTE (what reached them as a
    -- recipient is in ClubAnnouncementsMine). Anybody else 117851 (the treasurer alone) / 117001 (no role). Any status.
    -- Sets: access { CanWrite, Role, ClubStatus }, total { Total },
    --       announcements [{ AnnouncementID, Title, Scope, Targets, ToParents, ToPlayers, ToCoaches, ToBoard, IsImportant, AuthorName,
    --       AuthorRole, IsMine, SentAt, CorrectedAt, WithdrawnAt, Files, Recipients, Seen, Mailed }] -- newest first.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myany, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mylimit INT UNSIGNED DEFAULT LEAST(GREATEST(IFNULL(_Limit, 50), 1), 200);
    DECLARE myoffset INT UNSIGNED DEFAULT IFNULL(_Offset, 0);
    DECLARE myq VARCHAR(62) DEFAULT CONCAT('%', REPLACE(REPLACE(TRIM(IFNULL(_Q, '')), '%', ''), '_', ''), '%');
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myany);
    IF myfound = 0 OR myany = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF (mypres + mysec + mycoach + mymgr) = 0 THEN
        SELECT 117851 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres + mysec > 0, 1, 0);
    SELECT 'access' AS _set, IF(mystatus = 'active', 1, 0) AS `CanWrite`,
           IF(mypres = 1, 'president', IF(mysec = 1, 'secretary', IF(mycoach = 1, 'coach', 'team_manager'))) AS `Role`, mystatus AS `ClubStatus`;
    SELECT 'total' AS _set, COUNT(*) AS `Total`
        FROM `ClubAnnouncements` a
        WHERE a.`ClubID` = _ClubID AND (myboard = 1 OR a.`AuthorUserID` = _UserID) AND a.`Title` LIKE myq;
    SELECT 'announcements' AS _set, a.`AnnouncementID`, a.`Title`, a.`Scope`,
           (SELECT GROUP_CONCAT(IF(t.`Kind` = 'group', g.`Name`, s.`Sport`) ORDER BY 1 SEPARATOR ', ')
              FROM `ClubAnnouncementTargets` t
              LEFT JOIN `ClubGroups` g ON t.`Kind` = 'group' AND g.`GroupID` = t.`RefID`
              LEFT JOIN `Sections` s ON t.`Kind` = 'section' AND s.`SectionID` = t.`RefID`
              WHERE t.`AnnouncementID` = a.`AnnouncementID`) AS `Targets`,
           a.`ToParents`, a.`ToPlayers`, a.`ToCoaches`, a.`ToBoard`, a.`IsImportant`, a.`AuthorName`, a.`AuthorRole`,
           IF(a.`AuthorUserID` = _UserID, 1, 0) AS `IsMine`, a.`SentAt`, a.`CorrectedAt`, a.`WithdrawnAt`,
           (SELECT COUNT(*) FROM `ClubAnnouncementFiles` f WHERE f.`AnnouncementID` = a.`AnnouncementID`) AS `Files`,
           (SELECT COUNT(*) FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = a.`AnnouncementID`) AS `Recipients`,
           (SELECT COUNT(*) FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = a.`AnnouncementID` AND r.`SeenAt` IS NOT NULL) AS `Seen`,
           (SELECT COUNT(*) FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = a.`AnnouncementID` AND r.`MailState` = 'sent') AS `Mailed`
        FROM `ClubAnnouncements` a
        WHERE a.`ClubID` = _ClubID AND (myboard = 1 OR a.`AuthorUserID` = _UserID) AND a.`Title` LIKE myq
        ORDER BY a.`SentAt` DESC, a.`AnnouncementID` DESC
        LIMIT mylimit OFFSET myoffset;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
