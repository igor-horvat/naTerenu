USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonAccessCheck`;
DELIMITER $$
CREATE PROCEDURE `PersonAccessCheck`(
    IN  _UserID   INT UNSIGNED,
    IN  _PersonID INT UNSIGNED,
    OUT _Level    VARCHAR(10)      -- 'own' | 'full' | 'helper' | '' (none)
)
MyProc:BEGIN
    -- "MAY THIS USER ACT FOR THIS PERSON, AND AT WHICH LEVEL" -- THE one rule (PLAN §2.1 kind 2,
    -- §4.0): the caller's own person, or an active guardian link to it.
    --   own     the person is the caller's (an adult; a player with an own account from 16)
    --   full    a GUARDIAN: mum, dad or the legal guardian -- everything for the child
    --   helper  PRATNJA: the schedule, RSVP, attendance, announcements; nothing else
    --   ''      nothing: every proc answers "not found" (117301), so nobody learns a person exists
    -- 'own' wins over a link. THIS IS MemberAccessCheck's BASE: tasks 08 and 10 put the club's
    -- member record on top of it (member -> person -> this). Every parent-side procedure calls
    -- one of the two with the UserID from the token, never with a level from a request.
    -- Internal: INTO only, selects nothing to the client.
    SET _Level = '';
    IF IFNULL(_UserID, 0) = 0 OR IFNULL(_PersonID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Persons` p WHERE p.`PersonID` = _PersonID AND p.`UserID` = _UserID) THEN
        SET _Level = 'own';
        LEAVE MyProc;
    END IF;
    SELECT g.`Level` INTO _Level FROM `Guardians` g
        WHERE g.`ChildPersonID` = _PersonID AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
        LIMIT 1;
    SET _Level = IFNULL(_Level, '');
END $$

DELIMITER ;
