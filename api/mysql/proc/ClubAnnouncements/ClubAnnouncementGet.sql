USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementGet`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementGet`(
    IN _UserID         INT UNSIGNED,
    IN _AnnouncementID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE ANNOUNCEMENT (task 19): for a recipient, its author, the president or the secretary (ClubAnnouncementAccess; 117856
    -- otherwise, a 403). A WITHDRAWN one shows its recipients only the title, who withdrew it and when -- no text, no files,
    -- no old versions (its author and the board still see everything). Reading does not mark it seen: the app calls
    -- ClubAnnouncementSeenSet when it is opened on the screen.
    -- Sets: announcement { AnnouncementID, ClubID, ClubName, Title, Body, Scope, ToParents, ToPlayers, ToCoaches, ToBoard,
    --       IsImportant, AuthorName, AuthorRole, SentAt, CorrectedAt, WithdrawnAt, WithdrawnByName, WithdrawReason, Hidden },
    --       targets [{ Kind, RefID, Name }], files [{ FileID, FileName, MimeType, SizeBytes }],
    --       edits [{ EditID, OldTitle, OldBody, ByName, EditedAt }],
    --       my { IsRecipient, IsAuthor, IsBoard, CanManage, CanSeeSeen, SeenAt, Kinds, Via },
    --       counts { Recipients, Seen, Mailed } (CanSeeSeen only).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrec, myauth, myboard, mywd, myhide TINYINT UNSIGNED DEFAULT 0;
    CALL `ClubAnnouncementAccess`(_UserID, _AnnouncementID, myclub, myrec, myauth, myboard, mywd);
    IF myclub = 0 OR (myrec + myauth + myboard) = 0 THEN
        SELECT 117856 AS exit_code; LEAVE MyProc;
    END IF;
    SET myhide = IF(mywd = 1 AND myauth = 0 AND myboard = 0, 1, 0);
    SELECT 'announcement' AS _set, a.`AnnouncementID`, a.`ClubID`, c.`ShortName` AS `ClubName`, a.`Title`, IF(myhide = 1, '', a.`Body`) AS `Body`,
           a.`Scope`, a.`ToParents`, a.`ToPlayers`, a.`ToCoaches`, a.`ToBoard`, a.`IsImportant`, a.`AuthorName`, a.`AuthorRole`,
           a.`SentAt`, a.`CorrectedAt`, a.`WithdrawnAt`, a.`WithdrawnByName`, IF(myhide = 1, '', a.`WithdrawReason`) AS `WithdrawReason`,
           myhide AS `Hidden`, a.`RecipientCount`
        FROM `ClubAnnouncements` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
        WHERE a.`AnnouncementID` = _AnnouncementID;
    SELECT 'targets' AS _set, t.`Kind`, t.`RefID`, IF(t.`Kind` = 'group', g.`Name`, s.`Sport`) AS `Name`
        FROM `ClubAnnouncementTargets` t
        LEFT JOIN `ClubGroups` g ON t.`Kind` = 'group' AND g.`GroupID` = t.`RefID`
        LEFT JOIN `Sections` s ON t.`Kind` = 'section' AND s.`SectionID` = t.`RefID`
        WHERE t.`AnnouncementID` = _AnnouncementID ORDER BY t.`Kind`, `Name`;
    SELECT 'files' AS _set, f.`FileID`, f.`FileName`, f.`MimeType`, f.`SizeBytes`
        FROM `ClubAnnouncementFiles` f WHERE f.`AnnouncementID` = _AnnouncementID AND myhide = 0 ORDER BY f.`SortOrder`, f.`FileID`;
    SELECT 'edits' AS _set, e.`EditID`, e.`OldTitle`, e.`OldBody`, e.`ByName`, e.`EditedAt`
        FROM `ClubAnnouncementEdits` e WHERE e.`AnnouncementID` = _AnnouncementID AND myhide = 0 ORDER BY e.`EditID` DESC;
    SELECT 'my' AS _set, myrec AS `IsRecipient`, myauth AS `IsAuthor`, myboard AS `IsBoard`,
           IF(mywd = 0 AND (myauth + myboard) > 0, 1, 0) AS `CanManage`, IF((myauth + myboard) > 0, 1, 0) AS `CanSeeSeen`,
           r.`SeenAt`, IFNULL(r.`Kinds`, '') AS `Kinds`, r.`Via`
        FROM (SELECT 1 AS `one`) d
        LEFT JOIN `ClubAnnouncementRecipients` r ON r.`AnnouncementID` = _AnnouncementID AND r.`UserID` = _UserID;
    IF (myauth + myboard) > 0 THEN
        SELECT 'counts' AS _set, COUNT(*) AS `Recipients`, CAST(IFNULL(SUM(r.`SeenAt` IS NOT NULL), 0) AS UNSIGNED) AS `Seen`,
               CAST(IFNULL(SUM(r.`MailState` = 'sent'), 0) AS UNSIGNED) AS `Mailed`
            FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = _AnnouncementID;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
