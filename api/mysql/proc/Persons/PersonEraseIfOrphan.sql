USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonEraseIfOrphan`;
DELIMITER $$
CREATE PROCEDURE `PersonEraseIfOrphan`(
    IN  _PersonID INT UNSIGNED,
    OUT _Erased   TINYINT UNSIGNED,
    OUT _PhotoKey VARCHAR(255)     -- the erased person's photo, for the API to delete (or NULL)
)
MyProc:BEGIN
    -- "When a child's last guardian goes (removed, or the account deleted), a person that
    -- nothing else points at is erased" (PLAN §3.2 step 4). THE one place that decides it;
    -- called by GuardianEnd and AdminUserErase after a link ended.
    --   * a person with an account is never erased here (the account's own erase does that);
    --   * a child that still has a GUARDIAN (level full) stays;
    --   * with no guardian left, the helpers' links end too (a helper is somebody a guardian
    --     added: without a guardian nobody answers for the child), and the person is deleted
    --     -- UNLESS A CLUB'S MEMBER RECORD POINTS AT IT (ClubMembers.PersonID; task 08): then the
    --     person STAYS, with nobody tied to it -- the member record is "not claimed" again and
    --     the club can invite a guardian to the same person (task 10). A person no club points
    --     at is erased.
    -- Internal: no transaction of its own (the caller's), selects nothing.
    DECLARE myuser INT UNSIGNED DEFAULT NULL;
    DECLARE myfound INT UNSIGNED DEFAULT 0;
    SET _Erased = 0, _PhotoKey = NULL;
    SELECT COUNT(*), MAX(p.`UserID`), MAX(p.`PhotoS3Key`) INTO myfound, myuser, _PhotoKey
        FROM `Persons` p WHERE p.`PersonID` = _PersonID;
    IF myfound = 0 OR myuser IS NOT NULL THEN
        SET _PhotoKey = NULL;
        LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Guardians` g
               WHERE g.`ChildPersonID` = _PersonID AND g.`EndedAt` IS NULL AND g.`Level` = 'full') THEN
        SET _PhotoKey = NULL;
        LEAVE MyProc;
    END IF;
    UPDATE `GuardianInvites` gi
        INNER JOIN `GuardianInviteChildren` gc ON gc.`InviteID` = gi.`InviteID`
        SET gi.`Status` = 'revoked'
        WHERE gc.`ChildPersonID` = _PersonID AND gi.`Status` = 'pending'
          AND NOT EXISTS (SELECT 1 FROM (SELECT `InviteID`, `ChildPersonID` FROM `GuardianInviteChildren`) o
                          WHERE o.`InviteID` = gi.`InviteID` AND o.`ChildPersonID` <> _PersonID);
    IF EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`PersonID` = _PersonID) THEN
        -- A club's record points at it: kept, not claimed. Its photo was the guardians' and goes
        -- (_PhotoKey still names the file, for the API to delete; _Erased stays 0).
        UPDATE `Persons` SET `PhotoS3Key` = NULL WHERE `PersonID` = _PersonID;
        LEAVE MyProc;
    END IF;
    -- Guardians and GuardianInviteChildren rows go with the person (ON DELETE CASCADE).
    DELETE FROM `Persons` WHERE `PersonID` = _PersonID;
    SET _Erased = 1;
END $$

DELIMITER ;
