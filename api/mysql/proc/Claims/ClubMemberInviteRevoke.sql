USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberInviteRevoke`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberInviteRevoke`(
    IN _UserID   INT UNSIGNED,
    IN _InviteID INT UNSIGNED
)
MyProc:BEGIN
    -- Take a queued or pending invitation to claim back: the president or the secretary.
    -- Codes: 117101 no such open invitation of a club of yours | 117002.
    -- Sets: revoked { InviteID, ClubID, MemberID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    SELECT i.`ClubID`, i.`MemberID` INTO myclub, mymember FROM `MemberInvites` i
        WHERE i.`InviteID` = _InviteID AND i.`Status` IN ('queued', 'sending', 'pending') LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MemberInvites` SET `Status` = 'revoked' WHERE `InviteID` = _InviteID AND `Status` IN ('queued', 'sending', 'pending');
    SELECT 'revoked' AS _set, _InviteID AS `InviteID`, myclub AS `ClubID`, mymember AS `MemberID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
