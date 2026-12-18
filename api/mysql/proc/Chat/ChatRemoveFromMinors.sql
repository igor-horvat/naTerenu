USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatRemoveFromMinors`;
DELIMITER $$
CREATE PROCEDURE `ChatRemoveFromMinors`(
    IN _ClubID   INT UNSIGNED,
    IN _UserID   INT UNSIGNED,     -- the person kept out
    IN _Reason   VARCHAR(200),
    IN _ByUserID INT UNSIGNED
)
MyProc:BEGIN
    -- FOR TASK 21 (PLAN §4.13 step 4: a person under a CHILD-WORK BAN is removed from minors' conversations): an open
    -- ChatExclusions row for (club, person), then ChatRosterSync -- which takes them out, AS STAFF, of every conversation of
    -- the club with minors (HasMinors) and never puts them back while the row is open. Their own children's conversations
    -- as a guardian are not touched here (task 21 decides). Idempotent. INTERNAL: task 21's proc asks who may (the
    -- president) and holds the transaction; ChatExclusionLift undoes it.
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `ChatExclusions` (`ClubID`, `UserID`, `Reason`, `ByUserID`)
        SELECT _ClubID, _UserID, LEFT(IFNULL(_Reason, ''), 200), NULLIF(_ByUserID, 0) FROM DUAL
        WHERE NOT EXISTS (SELECT 1 FROM `ChatExclusions` x WHERE x.`ClubID` = _ClubID AND x.`UserID` = _UserID AND x.`LiftedAt` IS NULL);
    CALL `ChatRosterSync`(_ClubID);
END $$

DELIMITER ;
