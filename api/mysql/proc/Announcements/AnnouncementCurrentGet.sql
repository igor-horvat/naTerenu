USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AnnouncementCurrentGet`;
DELIMITER $$
CREATE PROCEDURE `AnnouncementCurrentGet`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- The Home card (DB 25, devel-PLAN 3B.1): the newest live announcement, in the
    -- caller's language, else in English. Live = IsActive and NOW() inside
    -- [StartsAt, EndsAt). An announcement with neither the caller's language nor EN is
    -- skipped -- an empty card is worse than none.
    --
    -- Returns the 'announcement' set: zero rows or one. (Zero rows is a real answer
    -- here; the set is tagged, so the API reads it with pickRow, never by index.)
    DECLARE mylang CHAR(2) DEFAULT 'EN';

    SELECT IFNULL(l.`LangISO`, 'EN') INTO mylang
        FROM `Users` u
        LEFT JOIN `UserSettings` s ON s.`UserID` = u.`UserID`
        LEFT JOIN `Languages` l ON l.`LangID` = COALESCE(s.`LangID`, u.`LangID`)
        WHERE u.`UserID` = _UserID
        LIMIT 1;

    SELECT 'announcement' AS _set,
           a.`AnnouncementID`,
           a.`LinkTarget`,
           a.`StartsAt`,
           a.`EndsAt`,
           COALESCE(mine.`LangISO`, en.`LangISO`) AS `LangISO`,
           COALESCE(mine.`Title`, en.`Title`)     AS `Title`,
           COALESCE(mine.`Body`, en.`Body`)       AS `Body`
      FROM `Announcements` a
      LEFT JOIN `AnnouncementTexts` mine
             ON mine.`AnnouncementID` = a.`AnnouncementID` AND mine.`LangISO` = mylang
      LEFT JOIN `AnnouncementTexts` en
             ON en.`AnnouncementID` = a.`AnnouncementID` AND en.`LangISO` = 'EN'
     WHERE a.`IsActive` = 1
       AND a.`StartsAt` <= NOW()
       AND (a.`EndsAt` IS NULL OR a.`EndsAt` > NOW())
       AND (mine.`AnnouncementID` IS NOT NULL OR en.`AnnouncementID` IS NOT NULL)
     ORDER BY a.`StartsAt` DESC, a.`AnnouncementID` DESC
     LIMIT 1;

    SELECT 0 AS exit_code;
END $$
DELIMITER ;
