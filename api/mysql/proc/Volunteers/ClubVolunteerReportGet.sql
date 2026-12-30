USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerReportGet`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerReportGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Year   SMALLINT UNSIGNED       -- the year reported (by 31 March of the next one)
)
MyProc:BEGIN
    -- THE YEARLY REPORT'S NUMBERS (izvješće o obavljenim uslugama ili aktivnostima organizatora volontiranja; PLAN §4.28 step 9;
    -- Zakon o volonterstvu čl. 33; Pravilnik NN 109/2021: the period 1.1.-31.12. (čl. 3), by 31 March (čl. 4), entered by the club in
    -- the ministry's system (čl. 7) -- THE APP NEVER SENDS IT). The president, the secretary or the treasurer. Raw rows: the API
    -- (volunteerRules.ts reportNumbers) counts them into the form's lines (people, of them long-term; by sex; the age groups 0-14,
    -- 15-17, 18-30, 31-45, 46-65, 66+; Croatian and foreign; where; the hours; the costs) and the CSV.
    --   COUNTED: a person with at least one CONFIRMED entry with a day in the year; the age on their first such day; long-term = one
    --   such action marked LongTerm; where = the regions of those actions ('' = Croatia); the services = those actions' kinds.
    --   NOT COUNTED and shown: hours still entered or disputed ('pending'); costs: the Blagajna entries of type `volunteer` dated in
    --   the year, not a storno nor stornoed, linked to a volunteer (VolunteerCosts) -- the unlinked ones as a warning.
    -- GET /clubs/:id/volunteers/report?Year=.
    -- Codes: 117001 | 118301 | 117401 | 118337 the year. Sets: club, people, pending, costs, unlinked, numbers.
    -- sensitive-exempt: it reads of Obligations only the club's own volunteers_report line (its status and id, for the report page's link) -- never a member's or a person's line
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfrom, myto, mydue DATE DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `VolunteerBoardAccess`(_UserID, _ClubID, 0, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Year, 0) < 2021 OR _Year > YEAR(mytoday) THEN
        SELECT 118337 AS exit_code; LEAVE MyProc;
    END IF;
    SET myfrom = MAKEDATE(_Year, 1), myto = MAKEDATE(_Year + 1, 1) - INTERVAL 1 DAY;
    CALL `HrWorkdayShift`(MAKEDATE(_Year + 1, 1) + INTERVAL 2 MONTH + INTERVAL 30 DAY, 0, mydue);
    SELECT 'club' AS _set, c.`ClubID`, c.`LegalName`, c.`ShortName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`, c.`ContactEmail`, c.`ContactPhone`,
           c.`Website`, c.`LegalForm`, _Year AS `Year`, DATE_FORMAT(mydue, '%Y-%m-%d') AS `DueOn`,
           IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
                   WHERE r.`ClubID` = c.`ClubID` AND r.`Role` = 'president' AND r.`Active` = 1 ORDER BY r.`ClubRoleID` LIMIT 1), '') AS `PresidentName`,
           IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
                   WHERE r.`ClubID` = c.`ClubID` AND r.`Role` = 'secretary' AND r.`Active` = 1 ORDER BY r.`ClubRoleID` LIMIT 1), '') AS `SecretaryName`,
           IFNULL((SELECT o.`Status` FROM `Obligations` o WHERE o.`ClubID` = c.`ClubID` AND o.`Kind` = 'volunteers_report' AND o.`ObKey` = CONCAT('y:', _Year) LIMIT 1), '') AS `ObligationStatus`,
           IFNULL((SELECT o.`ObligationID` FROM `Obligations` o WHERE o.`ClubID` = c.`ClubID` AND o.`Kind` = 'volunteers_report' AND o.`ObKey` = CONCAT('y:', _Year) LIMIT 1), 0) AS `ObligationID`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'people' AS _set, v.`VolunteerID`, v.`Kind`, v.`Name`, v.`Surname`, IF(IFNULL(m.`Sex`, '') <> '', m.`Sex`, v.`Sex`) AS `Sex`, v.`ForeignCitizen`,
           TIMESTAMPDIFF(YEAR, IFNULL(m.`BirthDate`, v.`BirthDate`), x.`FirstDay`) AS `Age`,
           x.`LongTerm`, x.`Regions`, x.`Services`, x.`Minutes`, x.`Actions`
        FROM (SELECT h.`VolunteerID`, MIN(h.`Day`) AS `FirstDay`, MAX(a.`LongTerm`) AS `LongTerm`,
                     GROUP_CONCAT(DISTINCT IF(a.`Abroad` = 1 AND a.`AbroadRegion` <> '', a.`AbroadRegion`, 'hr')
                                  ORDER BY IF(a.`Abroad` = 1 AND a.`AbroadRegion` <> '', a.`AbroadRegion`, 'hr')) AS `Regions`,
                     GROUP_CONCAT(DISTINCT a.`Service` ORDER BY a.`Service`) AS `Services`,
                     CAST(SUM(h.`Minutes`) AS UNSIGNED) AS `Minutes`, CAST(COUNT(DISTINCT h.`ActionID`) AS UNSIGNED) AS `Actions`
                FROM `VolunteerHours` h INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID`
                WHERE h.`ClubID` = _ClubID AND h.`Status` = 'confirmed' AND h.`Day` BETWEEN myfrom AND myto
                GROUP BY h.`VolunteerID`) x
        INNER JOIN `Volunteers` v ON v.`VolunteerID` = x.`VolunteerID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        ORDER BY v.`Surname`, v.`Name`, v.`VolunteerID`;
    SELECT 'pending' AS _set, CAST(COUNT(*) AS UNSIGNED) AS `Entries`, CAST(IFNULL(SUM(h.`Minutes`), 0) AS UNSIGNED) AS `Minutes`,
           CAST(COUNT(DISTINCT h.`VolunteerID`) AS UNSIGNED) AS `People`, CAST(IFNULL(SUM(h.`Status` = 'disputed'), 0) AS UNSIGNED) AS `Disputed`
        FROM `VolunteerHours` h WHERE h.`ClubID` = _ClubID AND h.`Status` <> 'confirmed' AND h.`Day` BETWEEN myfrom AND myto;
    SELECT 'costs' AS _set, k.`Kind`, CAST(IFNULL(SUM(e.`AmountCents`), 0) AS SIGNED) AS `Cents`, CAST(COUNT(e.`EntryID`) AS UNSIGNED) AS `Entries`
        FROM (SELECT 'travel' AS `Kind`, 1 AS `Ord` UNION ALL SELECT 'lodging', 2 UNION ALL SELECT 'food', 3 UNION ALL SELECT 'training', 4 UNION ALL SELECT 'other', 5) k
        LEFT JOIN `VolunteerCosts` vc ON vc.`ClubID` = _ClubID AND vc.`Kind` = k.`Kind`
        LEFT JOIN `TreasuryEntries` e ON e.`EntryID` = vc.`EntryID` AND e.`Kind` = 'out' AND e.`Status` = 'booked' AND e.`Type` = 'volunteer'
              AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL AND e.`EntryDate` BETWEEN myfrom AND myto
        GROUP BY k.`Kind`, k.`Ord` ORDER BY k.`Ord`;
    SELECT 'unlinked' AS _set, CAST(COUNT(*) AS UNSIGNED) AS `Entries`, CAST(IFNULL(SUM(e.`AmountCents`), 0) AS SIGNED) AS `Cents`
        FROM `TreasuryEntries` e
        WHERE e.`ClubID` = _ClubID AND e.`Kind` = 'out' AND e.`Status` = 'booked' AND e.`Type` = 'volunteer' AND e.`StornoOfEntryID` IS NULL
          AND e.`StornoByEntryID` IS NULL AND e.`EntryDate` BETWEEN myfrom AND myto
          AND NOT EXISTS (SELECT 1 FROM `VolunteerCosts` vc WHERE vc.`EntryID` = e.`EntryID`);
    SELECT 'numbers' AS _set,
           (SELECT CAST(COUNT(*) AS UNSIGNED) FROM `VolunteerConfirmations` c WHERE c.`ClubID` = _ClubID AND c.`Status` = 'issued'
               AND DATE(CONVERT_TZ(c.`IssuedAt`, 'UTC', 'Europe/Zagreb')) BETWEEN myfrom AND myto) AS `Confirmations`,
           (SELECT CAST(COUNT(DISTINCT h.`ActionID`) AS UNSIGNED) FROM `VolunteerHours` h WHERE h.`ClubID` = _ClubID AND h.`Status` = 'confirmed'
               AND h.`Day` BETWEEN myfrom AND myto) AS `Programs`,
           (SELECT CAST(COUNT(DISTINCT IFNULL(CAST(a.`LeaderUserID` AS CHAR), CONCAT('n:', a.`LeaderName`))) AS UNSIGNED)
               FROM `VolunteerActions` a WHERE a.`ClubID` = _ClubID
               AND (a.`LeaderUserID` IS NOT NULL OR a.`LeaderName` <> '')
               AND EXISTS (SELECT 1 FROM `VolunteerHours` h WHERE h.`ActionID` = a.`ActionID` AND h.`Status` = 'confirmed' AND h.`Day` BETWEEN myfrom AND myto)) AS `Coordinators`,
           (SELECT CAST(COUNT(*) AS UNSIGNED) FROM `VolunteerActions` a WHERE a.`ClubID` = _ClubID AND a.`Status` <> 'cancelled'
               AND a.`StartsOn` <= myto AND a.`EndsOn` >= myfrom) AS `ActionsInYear`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
