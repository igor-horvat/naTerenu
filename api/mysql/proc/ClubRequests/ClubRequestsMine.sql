USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRequestsMine`;
DELIMITER $$
CREATE PROCEDURE `ClubRequestsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- The asker sees the status of their own club requests (PLAN §3.1): waiting, approved (the
    -- club is then among "my clubs"), or refused with our admin's reason. Only the caller's.
    -- Sets: requests { RequestID, Oib, LegalName, ShortName, RoleClaimed, Status, RefuseReason,
    --       CreatedAt, DecidedAt, ClubID, ClubStatus }.
    SELECT 'requests' AS _set, q.`RequestID`, q.`Oib`, q.`LegalName`, q.`ShortName`, q.`RoleClaimed`, q.`Status`,
        q.`RefuseReason`, q.`CreatedAt`, q.`DecidedAt`,
        IF(q.`Status` = 'approved', q.`ClubID`, NULL) AS `ClubID`,
        IF(q.`Status` = 'approved', c.`Status`, NULL) AS `ClubStatus`
        FROM `ClubRequests` q LEFT JOIN `Clubs` c ON c.`ClubID` = q.`ClubID`
        WHERE q.`UserID` = _UserID
        ORDER BY q.`CreatedAt` DESC, q.`RequestID` DESC;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
