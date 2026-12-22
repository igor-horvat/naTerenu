USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentSidesOf`;
DELIMITER $$
CREATE PROCEDURE `TournamentSidesOf`(
    IN  _UserID   INT UNSIGNED,
    IN  _MatchID  INT UNSIGNED,
    OUT _Sides    TINYINT UNSIGNED   -- bit 1 the first side's (Entry1), bit 2 the second's (3: a guardian of players on both sides)
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21 step 5): FOR WHICH SIDE OF A TOURNAMENT MATCH DOES THIS USER ACT -- a player of the entry (the
    -- player or a doubles partner) by the player's own account or as a FULL guardian (MemberAccessCheck), never a helper. A guest
    -- has no account: the board enters for them. Selects nothing.
    DECLARE mya1, mya2, myb1, myb2, myclub, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Sides = 0;
    SELECT IFNULL(ea.`MemberID`, 0), IFNULL(ea.`PartnerMemberID`, 0), IFNULL(eb.`MemberID`, 0), IFNULL(eb.`PartnerMemberID`, 0), m.`ClubID`
        INTO mya1, mya2, myb1, myb2, myclub
        FROM `TournamentMatches` m
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        WHERE m.`MatchID` = IFNULL(_MatchID, 0) LIMIT 1;
    IF mya1 > 0 THEN
        SET mylevel = '';
        CALL `MemberAccessCheck`(_UserID, mya1, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN SET _Sides = _Sides | 1; END IF;
    END IF;
    IF mya2 > 0 THEN
        SET mylevel = '';
        CALL `MemberAccessCheck`(_UserID, mya2, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN SET _Sides = _Sides | 1; END IF;
    END IF;
    IF myb1 > 0 THEN
        SET mylevel = '';
        CALL `MemberAccessCheck`(_UserID, myb1, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN SET _Sides = _Sides | 2; END IF;
    END IF;
    IF myb2 > 0 THEN
        SET mylevel = '';
        CALL `MemberAccessCheck`(_UserID, myb2, mylevel, mymemberclub);
        IF mylevel IN ('own', 'full') AND mymemberclub = myclub THEN SET _Sides = _Sides | 2; END IF;
    END IF;
END $$

DELIMITER ;
