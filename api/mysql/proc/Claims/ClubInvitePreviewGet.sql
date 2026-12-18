USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubInvitePreviewGet`;
DELIMITER $$
CREATE PROCEDURE `ClubInvitePreviewGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Seen   TINYINT UNSIGNED     -- 1 = the board looked: the checklist's "preview" line turns green
)
MyProc:BEGIN
    -- "A CHECK BEFORE PARENTS HEAR OF IT" (PLAN §3.1 step 10; the checklist's line `preview`; task
    -- 10): the board (president, secretary, treasurer) sees what the parents will get -- the API
    -- draws the invitation mail and a sample letter from this -- and how many members can be
    -- reached by e-mail and how many need a letter. Nothing is sent. With _Seen the club remembers
    -- that somebody looked (Clubs.PreviewSeenAt), which is what ClubChecklistState reads.
    -- Codes: 117001 | 117002.
    -- Sets: preview { ClubID, ClubName, Status, SampleMember ('Luka H.'), Members, WithEmail, NoEmail,
    --       Claimed, Queued, PreviewSeenAt }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Seen, 0) = 1 AND mystatus NOT IN ('closed', 'paused') THEN
        UPDATE `Clubs` SET `PreviewSeenAt` = IFNULL(`PreviewSeenAt`, NOW()) WHERE `ClubID` = _ClubID;
    END IF;
    SELECT 'preview' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status`,
        IFNULL((SELECT TRIM(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', LEFT(m.`Surname`, 1), '.')))) FROM `ClubMembers` m
                WHERE m.`ClubID` = c.`ClubID` AND m.`LeftDate` IS NULL ORDER BY m.`MemberNo` LIMIT 1), 'Luka H.') AS `SampleMember`,
        (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = c.`ClubID` AND m.`LeftDate` IS NULL) AS `Members`,
        (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = c.`ClubID` AND m.`LeftDate` IS NULL
            AND EXISTS (SELECT 1 FROM `MemberContacts` k WHERE k.`MemberID` = m.`MemberID` AND k.`Email` <> '')) AS `WithEmail`,
        (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = c.`ClubID` AND m.`LeftDate` IS NULL
            AND NOT EXISTS (SELECT 1 FROM `MemberContacts` k WHERE k.`MemberID` = m.`MemberID` AND k.`Email` <> '')) AS `NoEmail`,
        (SELECT COUNT(*) FROM `MemberInvites` i WHERE i.`ClubID` = c.`ClubID` AND i.`Status` IN ('queued', 'sending')) AS `Queued`,
        c.`PreviewSeenAt`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
