USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberInvitesList`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberInvitesList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S INVITATIONS TO CLAIM (the console's "Članovi -> Pozivnice"; task 10): the president
    -- or the secretary. The newest 500. Status as stored, except a pending one past its 14 days:
    -- 'expired'. Prepared = the club is not active, so queued rows wait (nothing is sent in setup).
    -- Codes: 117001 | 117002.
    -- Sets: invites, summary { Queued, Pending, Accepted, Prepared }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'invites' AS _set, i.`InviteID`, i.`MemberID`, m.`MemberNo`, m.`Name` AS `MemberName`, m.`Surname` AS `MemberSurname`,
        i.`Email`, i.`Name`, i.`Relation`,
        IF(i.`Status` = 'pending' AND i.`ExpiresAt` <= NOW(), 'expired', IF(i.`Status` = 'sending', 'queued', i.`Status`)) AS `Status`,
        i.`CreatedAt`, i.`SentAt`, i.`ExpiresAt`, i.`AcceptedAt`,
        IFNULL((SELECT TRIM(CONCAT(b.`Name`, ' ', b.`Surname`)) FROM `Users` b WHERE b.`UserID` = i.`InvitedByUserID`), '') AS `InvitedByName`
        FROM `MemberInvites` i INNER JOIN `ClubMembers` m ON m.`MemberID` = i.`MemberID`
        WHERE i.`ClubID` = _ClubID ORDER BY i.`InviteID` DESC LIMIT 500;
    SELECT 'summary' AS _set,
        CAST(IFNULL(SUM(i.`Status` IN ('queued', 'sending')), 0) AS UNSIGNED) AS `Queued`,
        CAST(IFNULL(SUM(i.`Status` = 'pending' AND i.`ExpiresAt` > NOW()), 0) AS UNSIGNED) AS `Pending`,
        CAST(IFNULL(SUM(i.`Status` = 'accepted'), 0) AS UNSIGNED) AS `Accepted`,
        IF(mystatus = 'active', 0, 1) AS `Prepared`
        FROM `MemberInvites` i WHERE i.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
