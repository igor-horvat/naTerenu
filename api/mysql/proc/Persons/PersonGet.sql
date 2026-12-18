USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonGet`;
DELIMITER $$
CREATE PROCEDURE `PersonGet`(
    IN _UserID   INT UNSIGNED,
    IN _PersonID INT UNSIGNED
)
MyProc:BEGIN
    -- One person, for somebody who may act for it (PersonAccessCheck), with THE CHILD'S OTHER
    -- ADULTS BY NAME AND RELATION ONLY (PLAN §3.2 step 4): never an e-mail, a phone, a UserID or
    -- their other children. A helper sees the same list and can do nothing with it.
    -- Codes: 117301 no such person, or not yours.
    -- Sets: person { ..., MyLevel: own | full | helper }, adults (GuardianID, Name, Surname,
    --       Relation, Level, IsMe), invites (pending, only for a guardian: InviteID, Kind, Name,
    --       Relation, Level, ExpiresAt -- the address only for the one who sent it).
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    CALL `PersonAccessCheck`(_UserID, _PersonID, mylevel);
    IF mylevel = '' THEN
        SELECT 117301 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'person' AS _set, p.`PersonID`, p.`Name`, p.`Surname`, p.`BirthDate`, p.`Sex`,
        TIMESTAMPDIFF(YEAR, p.`BirthDate`, CURDATE()) AS `Age`,
        IF(p.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`,
        IF(p.`UserID` IS NULL, 0, 1) AS `HasAccount`, mylevel AS `MyLevel`
        FROM `Persons` p WHERE p.`PersonID` = _PersonID;
    SELECT 'adults' AS _set, g.`GuardianID`, u.`Name`, u.`Surname`, g.`Relation`, g.`Level`,
        IF(g.`AdultUserID` = _UserID, 1, 0) AS `IsMe`
        FROM `Guardians` g
        INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID`
        WHERE g.`ChildPersonID` = _PersonID AND g.`EndedAt` IS NULL
        ORDER BY g.`Level` = 'helper', g.`GuardianID`;
    SELECT 'invites' AS _set, gi.`InviteID`, gi.`Kind`, gi.`Name`, gi.`Relation`, gi.`Level`, gi.`ExpiresAt`,
        IF(gi.`InvitedByUserID` = _UserID, gi.`Email`, NULL) AS `Email`,
        IF(gi.`InvitedByUserID` = _UserID, 1, 0) AS `IsMine`
        FROM `GuardianInvites` gi
        INNER JOIN `GuardianInviteChildren` gc ON gc.`InviteID` = gi.`InviteID`
        WHERE mylevel = 'full' AND gc.`ChildPersonID` = _PersonID
          AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW()
        ORDER BY gi.`InviteID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
