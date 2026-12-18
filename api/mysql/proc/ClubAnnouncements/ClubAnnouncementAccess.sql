USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementAccess`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementAccess`(
    IN  _UserID         INT UNSIGNED,
    IN  _AnnouncementID INT UNSIGNED,
    OUT _ClubID         INT UNSIGNED,      -- 0 = no such announcement
    OUT _IsRecipient    TINYINT UNSIGNED,  -- it went to the caller (a ClubAnnouncementRecipients row)
    OUT _IsAuthor       TINYINT UNSIGNED,  -- the caller wrote it AND still writes in the club (a president / secretary / coach / team-manager role)
    OUT _IsBoard        TINYINT UNSIGNED,  -- the club's president or secretary (they write to anyone, so they see every one)
    OUT _Withdrawn      TINYINT UNSIGNED
)
MyProc:BEGIN
    -- WHO MAY SEE ONE ANNOUNCEMENT (task 19), the one place: READ = a recipient, its author, the president or the secretary
    -- (anybody else: "no such announcement", 117856 in the callers, a 403); MANAGE (correct, withdraw) and SEEN BY = its
    -- author or the president / secretary. A withdrawn one shows a RECIPIENT only that it was withdrawn (no text, no files).
    -- Twin: announcementRules.ts announcementAccess(). Internal: INTO only.
    DECLARE myauthor INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ClubID = 0, _IsRecipient = 0, _IsAuthor = 0, _IsBoard = 0, _Withdrawn = 0;
    SELECT a.`ClubID`, IFNULL(a.`AuthorUserID`, 0), IF(a.`WithdrawnAt` IS NULL, 0, 1) INTO _ClubID, myauthor, _Withdrawn
        FROM `ClubAnnouncements` a WHERE a.`AnnouncementID` = _AnnouncementID LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _ClubID = IFNULL(_ClubID, 0); LEAVE MyProc;
    END IF;
    SET _IsRecipient = IF(EXISTS (SELECT 1 FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = _AnnouncementID AND r.`UserID` = _UserID), 1, 0);
    -- task 26: a CLOSED club is lost to its members and parents (PLAN §3.1): being a recipient no longer opens it
    IF EXISTS (SELECT 1 FROM `Clubs` cl WHERE cl.`ClubID` = _ClubID AND cl.`Status` = 'closed') THEN
        SET _IsRecipient = 0;
    END IF;
    SET _IsBoard = IF(EXISTS (SELECT 1 FROM `ClubRoles` cr WHERE cr.`ClubID` = _ClubID AND cr.`UserID` = _UserID AND cr.`Active` = 1
                                  AND cr.`Role` IN ('president', 'secretary')), 1, 0);
    SET _IsAuthor = IF(myauthor = _UserID AND EXISTS (SELECT 1 FROM `ClubRoles` cr WHERE cr.`ClubID` = _ClubID AND cr.`UserID` = _UserID
                                                       AND cr.`Active` = 1 AND cr.`Role` IN ('president', 'secretary', 'coach', 'team_manager')), 1, 0);
END $$

DELIMITER ;
