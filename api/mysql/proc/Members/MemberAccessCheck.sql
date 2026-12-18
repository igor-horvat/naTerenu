USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberAccessCheck`;
DELIMITER $$
CREATE PROCEDURE `MemberAccessCheck`(
    IN  _UserID      INT UNSIGNED,
    IN  _MemberID    INT UNSIGNED,
    OUT _Level       VARCHAR(10),     -- 'own' | 'full' | 'helper' | '' (none)
    OUT _MemberClub  INT UNSIGNED     -- the member's club (0 when the level is '')
)
MyProc:BEGIN
    -- "MAY THIS USER ACT FOR THIS MEMBER, AND AT WHICH LEVEL" (PLAN §2.1 kind 2, §4.0) -- THE one
    -- check of the parents' and the players' side: member record -> its person -> PersonAccessCheck.
    --   own     the member is the caller (an adult member; a player with an own account from 16)
    --   full    a GUARDIAN of the member (mama, tata, skrbnik): everything for the child
    --   helper  PRATNJA: only what PLAN §2.1 lists (the schedule, RSVP, attendance, announcements)
    --   ''      nothing: the proc answers "not found" (117501), so nobody learns a record exists
    -- A record nobody claimed (PersonID NULL) answers '' for everybody: the club's own people reach
    -- it through their CLUB ROLE (ClubAccessGet), never through this.
    -- EVERY PARENT-SIDE PROCEDURE CALLS THIS with the UserID from the token and decides by _Level;
    -- no route takes a level, a person or a club from the request.
    -- Internal: INTO only, selects nothing to the client.
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SET _Level = '', _MemberClub = 0;
    IF IFNULL(_UserID, 0) = 0 OR IFNULL(_MemberID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT m.`PersonID`, m.`ClubID` INTO myperson, myclub FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF myperson IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `PersonAccessCheck`(_UserID, myperson, _Level);
    IF _Level <> '' THEN
        SET _MemberClub = myclub;
    END IF;
END $$

DELIMITER ;
