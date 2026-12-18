USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementPrefsSave`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementPrefsSave`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _PushOn  TINYINT UNSIGNED,    -- NULL = keep
    IN _EmailOn TINYINT UNSIGNED     -- NULL = keep
)
MyProc:BEGIN
    -- My push / mail switch for one club's announcements (task 19). An ACCOUNT setting: no ClubWriteCheck, any status. Only a
    -- club ClubAnnouncementPrefsGet lists for me (117861, a 403, otherwise -- nobody learns which clubs exist). Both back on =
    -- the row goes (no row = on). Important ones still come by mail (the switch's own note says so).
    -- Sets: as ClubAnnouncementPrefsGet.
    DECLARE mylisted TINYINT UNSIGNED DEFAULT 0;
    DECLARE mypush, mymail TINYINT UNSIGNED DEFAULT 1;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET mylisted = IF(EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = _ClubID AND c.`Status` NOT IN ('requested', 'closed')
                              AND (EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = c.`ClubID` AND r.`UserID` = _UserID AND r.`Active` = 1)
                                   OR EXISTS (SELECT 1 FROM `Persons` p INNER JOIN `ClubMembers` m ON m.`PersonID` = p.`PersonID`
                                              WHERE p.`UserID` = _UserID AND m.`ClubID` = c.`ClubID`)
                                   OR EXISTS (SELECT 1 FROM `Guardians` g INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID`
                                              WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND m.`ClubID` = c.`ClubID`)
                                   OR EXISTS (SELECT 1 FROM `ClubAnnouncementRecipients` x INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = x.`AnnouncementID`
                                              WHERE x.`UserID` = _UserID AND a.`ClubID` = c.`ClubID`))), 1, 0);
    IF mylisted = 0 THEN
        SELECT 117861 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT p.`PushOn`, p.`EmailOn` INTO mypush, mymail FROM `ClubAnnouncementPrefs` p WHERE p.`UserID` = _UserID AND p.`ClubID` = _ClubID LIMIT 1;
    SET mypush = IF(_PushOn IS NULL, mypush, IF(_PushOn = 1, 1, 0)), mymail = IF(_EmailOn IS NULL, mymail, IF(_EmailOn = 1, 1, 0));
    IF mypush = 1 AND mymail = 1 THEN
        DELETE FROM `ClubAnnouncementPrefs` WHERE `UserID` = _UserID AND `ClubID` = _ClubID;
    ELSE
        INSERT INTO `ClubAnnouncementPrefs` (`UserID`, `ClubID`, `PushOn`, `EmailOn`) VALUES (_UserID, _ClubID, mypush, mymail)
            ON DUPLICATE KEY UPDATE `PushOn` = mypush, `EmailOn` = mymail;
    END IF;
    CALL `ClubAnnouncementPrefsGet`(_UserID);
END $$

DELIMITER ;
