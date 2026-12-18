USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDecisionsList`;
DELIMITER $$
CREATE PROCEDURE `ClubDecisionsList`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _Year      SMALLINT UNSIGNED,  -- 0 = every year
    IN _Q         VARCHAR(60),        -- '' = all; else in the title, the text, the session or the number ("7/2027")
    IN _ForExport TINYINT UNSIGNED    -- 1 = THE REGISTER AS A FILE (PDF / Excel): the board only, an (Uprava) feature, with the texts
)
MyProc:BEGIN
    -- A CLUB'S REGISTER OF DECISIONS (PLAN §4.15 "The register of decisions" steps 3-4; task 24): DecisionAccess decides -- the board
    -- every decision, a reader (staff, a member, a member's full guardian) only those with Visibility 'members'; 117001 otherwise.
    -- In the register's order (year, number). Each row says what it replaces ("ispravlja / stavlja izvan snage 3/2026") and what
    -- replaced it ("zamijenjena odlukom 9/2026") -- both worked out from the newer row: no row is ever changed. A reader sees the
    -- number of a board-only decision a published one names, never its title.
    -- _ForExport 1: the board only (117978), ClubPlanCheck 2 (Uprava; free while beta_all_free), the full texts and the club's header.
    -- Sets: access { Board, CanEnter, ClubName, ClubStatus }, years [{ Year, Count }], decisions, club? (export).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myq VARCHAR(62) DEFAULT CONCAT('%', TRIM(IFNULL(_Q, '')), '%');
    CALL `DecisionAccess`(_UserID, _ClubID, mycode, myboard, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ForExport, 0) = 1 THEN
        IF myboard = 0 THEN
            SELECT 117978 AS exit_code; LEAVE MyProc;
        END IF;
        CALL `ClubPlanCheck`(_ClubID, 2, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT 'access' AS _set, myboard AS `Board`, myenter AS `CanEnter`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'years' AS _set, d.`Year`, COUNT(*) AS `Count`
        FROM `Decisions` d WHERE d.`ClubID` = _ClubID AND (myboard = 1 OR d.`Visibility` = 'members')
        GROUP BY d.`Year` ORDER BY d.`Year` DESC;
    SELECT 'decisions' AS _set, d.`DecisionID`, d.`Year`, d.`Number`, CONCAT(d.`Number`, '/', d.`Year`) AS `Label`, d.`Body`,
           DATE_FORMAT(d.`SessionDate`, '%Y-%m-%d') AS `SessionDate`, d.`Session`, d.`Title`,
           IF(IFNULL(_ForExport, 0) = 1, d.`Text`, LEFT(d.`Text`, 240)) AS `Text`, d.`Visibility`, d.`PollID`,
           IFNULL((SELECT p.`Question` FROM `Polls` p WHERE p.`PollID` = d.`PollID`), '') AS `PollQuestion`,
           d.`ReplacesDecisionID`, d.`ReplaceKind`,
           IFNULL((SELECT CONCAT(o.`Number`, '/', o.`Year`) FROM `Decisions` o WHERE o.`DecisionID` = d.`ReplacesDecisionID`), '') AS `ReplacesLabel`,
           n.`DecisionID` AS `ReplacedByID`, IFNULL(CONCAT(n.`Number`, '/', n.`Year`), '') AS `ReplacedByLabel`,
           IFNULL(n.`ReplaceKind`, '') AS `ReplacedByKind`,
           IF(n.`DecisionID` IS NOT NULL AND (myboard = 1 OR n.`Visibility` = 'members'), 1, 0) AS `ReplacedByVisible`,
           (SELECT COUNT(*) FROM `DecisionFiles` f WHERE f.`DecisionID` = d.`DecisionID`) AS `Files`,
           d.`EnteredByName`, d.`EnteredByRole`, DATE_FORMAT(d.`EnteredAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EnteredAt`
        FROM `Decisions` d
        LEFT JOIN `Decisions` n ON n.`ReplacesDecisionID` = d.`DecisionID`
        WHERE d.`ClubID` = _ClubID AND (myboard = 1 OR d.`Visibility` = 'members')
          AND (IFNULL(_Year, 0) = 0 OR d.`Year` = _Year)
          AND (TRIM(IFNULL(_Q, '')) = '' OR d.`Title` LIKE myq OR d.`Text` LIKE myq OR d.`Session` LIKE myq
               OR CONCAT(d.`Number`, '/', d.`Year`) = TRIM(_Q))
        ORDER BY d.`Year` DESC, d.`Number` DESC
        LIMIT 2000;
    IF IFNULL(_ForExport, 0) = 1 THEN
        SELECT 'club' AS _set, c.`ShortName`, c.`LegalName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`
            FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
