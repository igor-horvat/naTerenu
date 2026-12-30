USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVotesList`;
DELIMITER $$
CREATE PROCEDURE `ClubVotesList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S VOTES, FOR THE BOARD (task 80; PLAN §4.25): newest first, each with its roll's counts now (after corrections) and its
    -- open objections. VoteBoardAccess (118225 / 117001).
    -- Sets: access { ClubID, ClubStatus, Role, CanEnter, HasStatute },
    --       votes [{ VoteID, Year, No, Title, TypeCode, Body, Binding, Secret, Status, StartsAt, RollDate, RollSize, RollEligible,
    --                EligibleNow, OpenObjections, CalledByName, CalledAt, CancelledAt,
    --                task 81: EndsAt, Phase (called | open | finished | cancelled | roll = task 80's, no ballots), DecisionID }] --
    --                no turnout before the end (VoteGet's result says it once counted).
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    CALL `VoteBoardAccess`(_UserID, _ClubID, mycode, mystatus, mypres, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'access' AS _set, _ClubID AS `ClubID`, mystatus AS `ClubStatus`, myrole AS `Role`, myenter AS `CanEnter`,
           IF(EXISTS (SELECT 1 FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID AND s.`Status` = 'confirmed'), 1, 0) AS `HasStatute`;
    SELECT 'votes' AS _set, v.`VoteID`, v.`Year`, v.`No`, v.`Title`, v.`TypeCode`, v.`Body`, v.`Binding`, v.`Secret`, v.`Status`,
           DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`, DATE_FORMAT(v.`RollDate`, '%Y-%m-%d') AS `RollDate`,
           v.`RollSize`, v.`RollEligible`,
           (SELECT COUNT(*) FROM `VoteRoll` r WHERE r.`VoteID` = v.`VoteID` AND r.`Eligible` = 1) AS `EligibleNow`,
           (SELECT COUNT(*) FROM `VoteObjections` o WHERE o.`VoteID` = v.`VoteID` AND o.`Status` = 'open') AS `OpenObjections`,
           v.`CalledByName`, DATE_FORMAT(v.`CalledAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CalledAt`,
           DATE_FORMAT(v.`CancelledAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CancelledAt`,
           DATE_FORMAT(v.`EndsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EndsAt`,
           IF(v.`Status` = 'cancelled', 'cancelled', IF(v.`EndsAt` IS NULL, 'roll', IF(v.`FinishedAt` IS NOT NULL OR v.`EndsAt` <= UTC_TIMESTAMP(), 'finished',
              IF(v.`StartsAt` > UTC_TIMESTAMP(), 'called', 'open')))) AS `Phase`, v.`DecisionID`,
           v.`Mode`, DATE_FORMAT(v.`OpenedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OpenedAt`, DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt`
        FROM `Votes` v WHERE v.`ClubID` = _ClubID AND v.`Mode` <> 'round'
        ORDER BY v.`Year` DESC, v.`No` DESC
        LIMIT 500;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
