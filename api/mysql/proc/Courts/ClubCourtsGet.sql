USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtsGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S COURTS AND THEIR SETTINGS (PLAN §4.18 steps 1-3; task 70): the console's Tereni. THE CLUB'S STAFF read it
    -- (president, treasurer, secretary, coach); the president and the secretary change it (my.CanEdit). The feature 'courts'
    -- must be on (NK Primjer gets 118036). Task 71: my.PricesOn (the feature 'courtPrices') and my.CanPrice (the president and the
    -- treasurer: Tereni › Cijene, ClubCourtPricesGet).
    -- Codes: 117001 | 117002 | 118035-118037.
    -- Sets: my, courts, sections (the club's, for "the sports it serves"), rules, periods, hours, blocks (not removed, not over).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myslot, mymin, mymax, myahead, mymaxopen, mycancel SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myseenames TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 AND mycoach = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `CourtRulesRead`(_ClubID, myslot, mymin, mymax, myahead, mymaxopen, mycancel, myseenames);
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mycode);
    SELECT 'my' AS _set, _ClubID AS `ClubID`, IF(mypres = 1 OR mysec = 1, 1, 0) AS `CanEdit`,
            IF(mypres = 1 OR mytreas = 1 OR mysec = 1, 1, 0) AS `CanBlock`, mystatus AS `ClubStatus`,
            IF(mycode = 0, 1, 0) AS `PricesOn`, IF(mycode = 0 AND (mypres = 1 OR mytreas = 1), 1, 0) AS `CanPrice`;
    SELECT 'courts' AS _set, p.`PlaceID`, p.`Name`, p.`Address`, p.`Surface`, p.`Indoor`, p.`Lights`, p.`Bookable`, p.`Active`,
            (SELECT GROUP_CONCAT(cs.`SectionID` ORDER BY cs.`SectionID`) FROM `CourtSections` cs WHERE cs.`PlaceID` = p.`PlaceID`) AS `SectionIDs`
        FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Kind` = 'court'
        ORDER BY p.`Active` DESC, p.`Name`, p.`PlaceID`;
    SELECT 'sections' AS _set, s.`SectionID`, s.`Sport`, s.`Active`
        FROM `Sections` s WHERE s.`ClubID` = _ClubID ORDER BY s.`Active` DESC, s.`Sport`;
    SELECT 'rules' AS _set, myslot AS `SlotMinutes`, mymin AS `MinMinutes`, mymax AS `MaxMinutes`, myahead AS `DaysAhead`,
            mymaxopen AS `MaxOpen`, mycancel AS `CancelHours`, myseenames AS `MembersSeeNames`;
    SELECT 'periods' AS _set, cp.`PeriodID`, cp.`PlaceID`, cp.`Name`, DATE_FORMAT(cp.`FromDate`, '%Y-%m-%d') AS `FromDate`,
            DATE_FORMAT(cp.`ToDate`, '%Y-%m-%d') AS `ToDate`, IF(mytoday BETWEEN cp.`FromDate` AND cp.`ToDate`, 1, 0) AS `Current`
        FROM `CourtPeriods` cp WHERE cp.`ClubID` = _ClubID
        ORDER BY cp.`PlaceID` IS NOT NULL, cp.`PlaceID`, cp.`FromDate`, cp.`PeriodID`;
    SELECT 'hours' AS _set, h.`PeriodID`, h.`Weekday`, TIME_FORMAT(h.`OpensAt`, '%H:%i') AS `OpensAt`, TIME_FORMAT(h.`ClosesAt`, '%H:%i') AS `ClosesAt`
        FROM `CourtHours` h INNER JOIN `CourtPeriods` cp ON cp.`PeriodID` = h.`PeriodID`
        WHERE cp.`ClubID` = _ClubID ORDER BY h.`PeriodID`, h.`Weekday`;
    SELECT 'blocks' AS _set, b.`BlockID`, b.`PlaceID`, IFNULL(p.`Name`, '') AS `Court`, b.`Reason`,
            DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(b.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
            b.`RepeatDays`, DATE_FORMAT(b.`RepeatUntil`, '%Y-%m-%d') AS `RepeatUntil`
        FROM `CourtBlocks` b LEFT JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
        WHERE b.`ClubID` = _ClubID AND b.`RemovedAt` IS NULL
          AND IF(b.`RepeatDays` = 0, DATE(b.`EndLocal`), b.`RepeatUntil`) >= mytoday
        ORDER BY b.`StartLocal`, b.`BlockID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
