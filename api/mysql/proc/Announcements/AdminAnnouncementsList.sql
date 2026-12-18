USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminAnnouncementsList`;
DELIMITER $$
CREATE PROCEDURE `AdminAnnouncementsList`(
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- The console's Announcements page (DB 25): every announcement, newest first, and
    -- every text of each. Staff only (115202), here as well as by @Roles('admin').
    --
    -- Two tagged sets: 'announcements' and 'texts' (read with pickSet).
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT 'announcements' AS _set,
           a.`AnnouncementID`, a.`LinkTarget`, a.`StartsAt`, a.`EndsAt`, a.`IsActive`,
           a.`CreatedByUserID`, a.`UpdatedByUserID`, a.`CreatedAt`, a.`DateLC`,
           (a.`IsActive` = 1 AND a.`StartsAt` <= NOW() AND (a.`EndsAt` IS NULL OR a.`EndsAt` > NOW())) AS `IsLive`
      FROM `Announcements` a
     ORDER BY a.`StartsAt` DESC, a.`AnnouncementID` DESC
     LIMIT 200;

    SELECT 'texts' AS _set, t.`AnnouncementID`, t.`LangISO`, t.`Title`, t.`Body`
      FROM `AnnouncementTexts` t
      INNER JOIN (SELECT `AnnouncementID` FROM `Announcements`
                   ORDER BY `StartsAt` DESC, `AnnouncementID` DESC LIMIT 200) top
              ON top.`AnnouncementID` = t.`AnnouncementID`
     ORDER BY t.`AnnouncementID` DESC, t.`LangISO`;

    SELECT 0 AS exit_code;
END $$
DELIMITER ;
