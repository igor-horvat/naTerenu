USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberCardsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberCardsGet`(
    IN _UserID    INT UNSIGNED,
    IN _MemberID  INT UNSIGNED
)
MyProc:BEGIN
    -- A MEMBER'S CARDS FOR THE BOARD (PLAN §4.23 step 3; task 78: the console's member panel, "Clanska iskaznica"): the
    -- president and the secretary (MemberCardAccess's board) see every card the member had -- the app card's state, each
    -- printed card with its number, who made and who cancelled it and why -- and may print a new one or cancel one. NEVER
    -- a key or a ref: printing goes through GET /cards/:id/pdf. Anybody else 118186.
    -- Sets: member { MemberID, ClubID, Name, Surname, HasLeft }, cards [...] (newest first, at most 20), my { CanEdit }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleft TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mywc INT DEFAULT 0;
    CALL `MemberCardAccess`(_UserID, _MemberID, myclub, mylevel, myboard, myleft);
    IF myclub = 0 OR myboard = 0 THEN
        SELECT 118186 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mywc);
    SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`Name`, m.`Surname`, myleft AS `HasLeft` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
    SELECT 'cards' AS _set, k.`CardID`, k.`Kind`, k.`PrintNo`, k.`Status`, DATE_FORMAT(k.`IssuedAt`, '%Y-%m-%d %H:%i') AS `IssuedAt`, k.`IssuedByName`,
        DATE_FORMAT(k.`CancelledAt`, '%Y-%m-%d %H:%i') AS `CancelledAt`, k.`CancelledByName`, k.`CancelReason`
        FROM `MemberCards` k WHERE k.`MemberID` = _MemberID ORDER BY k.`CardID` DESC LIMIT 20;
    SELECT 'my' AS _set, IF(mywc = 0 AND myleft = 0, 1, 0) AS `CanEdit`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
