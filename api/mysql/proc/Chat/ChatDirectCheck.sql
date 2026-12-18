USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatDirectCheck`;
DELIMITER $$
CREATE PROCEDURE `ChatDirectCheck`(
    IN  _ClubID  INT UNSIGNED,
    IN  _UserA   INT UNSIGNED,
    IN  _UserB   INT UNSIGNED,
    OUT _Code    INT,               -- 0 = these two may have a private chat in this club
    OUT _StandA  VARCHAR(10),       -- staff | player | parent: what each is in it as
    OUT _StandB  VARCHAR(10)
)
MyProc:BEGIN
    -- RULE 1 AND RULE 4 FOR A PRIVATE CHAT (PLAN §4.9; task 18; chatRules.ts directDecision is its twin, in this order):
    --   117805  oneself
    --   117809  either has no standing in the club's chat (a helper only, a stranger, an erased account)
    --   117806  either is a MINOR: no private chat between an adult and a minor (rule 1), and minors have no direct chats
    --           in v1 (rule 4) -- the app offers "Poruka igraču i roditeljima" instead
    --   0       one of them is STAFF (a club role) and the other an adult with standing (staff, an adult player, a parent)
    --   0       both are PARENTS (full guardians) of members now in ONE current group, and the club allows it
    --           (Clubs.ParentChats)
    --   117807  parent <-> parent of no shared group, or the club does not allow it
    --   117808  any other pair (an adult player and a parent, two adult players): not in v1
    -- Asked when a direct chat is made (ConversationDirectEnsure) AND on every write in one (ConversationAccessCheck): a
    -- pair that is no longer allowed reads its history and writes nothing. Internal, OUT only.
    DECLARE mysa, myba, mypa, myqa, myma TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysb, mybb, mypb, myqb, mymb TINYINT UNSIGNED DEFAULT 0;
    DECLARE myparentchats TINYINT UNSIGNED DEFAULT 0;
    DECLARE myshared INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0, _StandA = '', _StandB = '';
    IF IFNULL(_UserA, 0) = IFNULL(_UserB, 0) THEN
        SET _Code = 117805; LEAVE MyProc;
    END IF;
    CALL `ChatStandingGet`(_ClubID, _UserA, mysa, myba, myqa, mypa, myma);
    CALL `ChatStandingGet`(_ClubID, _UserB, mysb, mybb, myqb, mypb, mymb);
    IF (mysa + myqa + mypa) = 0 OR (mysb + myqb + mypb) = 0 THEN
        SET _Code = 117809; LEAVE MyProc;
    END IF;
    IF myma = 1 OR mymb = 1 THEN
        SET _Code = 117806; LEAVE MyProc;
    END IF;
    SET _StandA = IF(mysa = 1, 'staff', IF(mypa = 1, 'parent', 'player'));
    SET _StandB = IF(mysb = 1, 'staff', IF(mypb = 1, 'parent', 'player'));
    IF mysa = 1 OR mysb = 1 THEN
        LEAVE MyProc;
    END IF;
    IF mypa = 1 AND mypb = 1 THEN
        SELECT c.`ParentChats` INTO myparentchats FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
        SELECT COUNT(*) INTO myshared
            FROM `Guardians` ga
            INNER JOIN `ClubMembers` ma ON ma.`PersonID` = ga.`ChildPersonID` AND ma.`ClubID` = _ClubID
                AND (ma.`LeftDate` IS NULL OR ma.`LeftDate` > CURDATE())
            INNER JOIN `MemberGroups` mga ON mga.`MemberID` = ma.`MemberID` AND mga.`ToDate` IS NULL
            INNER JOIN `ClubGroups` g ON g.`GroupID` = mga.`GroupID` AND g.`Active` = 1
            INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
            INNER JOIN `MemberGroups` mgb ON mgb.`GroupID` = mga.`GroupID` AND mgb.`ToDate` IS NULL
            INNER JOIN `ClubMembers` mb ON mb.`MemberID` = mgb.`MemberID` AND (mb.`LeftDate` IS NULL OR mb.`LeftDate` > CURDATE())
            INNER JOIN `Guardians` gb ON gb.`ChildPersonID` = mb.`PersonID` AND gb.`AdultUserID` = _UserB
                AND gb.`EndedAt` IS NULL AND gb.`Level` = 'full'
            WHERE ga.`AdultUserID` = _UserA AND ga.`EndedAt` IS NULL AND ga.`Level` = 'full';
        IF IFNULL(myparentchats, 0) = 1 AND myshared > 0 THEN
            LEAVE MyProc;
        END IF;
        SET _Code = 117807; LEAVE MyProc;
    END IF;
    SET _Code = 117808;
END $$

DELIMITER ;
