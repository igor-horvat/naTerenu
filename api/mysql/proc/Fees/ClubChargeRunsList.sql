USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeRunsList`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeRunsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S CHARGE RUNS, newest first (PLAN §4.3 step 3; task 12): THE TREASURER OR THE
    -- PRESIDENT. A draft counts its lines as they are now; an issued run says what was issued.
    -- Codes: 117001 | 117002.
    -- Sets: runs, club { ClubID, Status, ChargeRunDay, AutoIssueCharges, Plans }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'runs' AS _set, r.`RunID`, r.`Period`, r.`Status`, r.`DraftedAt`, r.`DraftedByName`, IF(r.`DraftedByUserID` IS NULL, 1, 0) AS `ByJob`,
        r.`RefreshedAt`, r.`IssuedAt`, r.`IssuedByName`, r.`Auto`,
        IF(r.`Status` = 'issued', r.`Lines`,
           (SELECT COUNT(*) FROM `ChargeRunLines` l WHERE l.`RunID` = r.`RunID` AND l.`Skip` = 0 AND l.`Exempt` = 0 AND l.`AmountCents` > 0)) AS `Lines`,
        IF(r.`Status` = 'issued', r.`TotalCents`,
           CAST(IFNULL((SELECT SUM(l.`AmountCents`) FROM `ChargeRunLines` l WHERE l.`RunID` = r.`RunID` AND l.`Skip` = 0 AND l.`Exempt` = 0), 0) AS UNSIGNED)) AS `TotalCents`
        FROM `ChargeRuns` r
        WHERE r.`ClubID` = _ClubID
        ORDER BY (r.`Status` = 'draft') DESC, r.`Period` DESC, r.`RunID` DESC
        LIMIT 120;
    SELECT 'club' AS _set, c.`ClubID`, c.`Status`, c.`ChargeRunDay`, c.`AutoIssueCharges`,
        (SELECT COUNT(*) FROM `FeePlans` p WHERE p.`ClubID` = c.`ClubID` AND p.`Active` = 1) AS `Plans`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
