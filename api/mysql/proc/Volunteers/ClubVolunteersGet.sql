USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteersGet`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteersGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Year   SMALLINT UNSIGNED     -- the year whose confirmed hours the list counts (NULL = this year)
)
MyProc:BEGIN
    -- THE CONSOLE'S VOLONTERI (PLAN §4.28; task 83): the president, the secretary (everything) and the treasurer (to record costs).
    -- Sets: my { Board, Money, Year }, actions [every action, newest first, with Signed, Accepted, ContractsMissing (accepted, a written
    -- contract required -- volunteerRules.ts contractReasons -- and no scan yet)], volunteers [one per person: Kind, the name, the
    -- actions accepted, the year's confirmed and waiting minutes, HasAccount; the board also the age today, the sex and the
    -- citizenship], requests [the confirmations asked for and not issued yet]. No contact, no OIB, no criminal-record answer here.
    -- GET /clubs/:id/volunteers?Year=. Codes: 117001 | 118301 | 117401.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE myyear SMALLINT UNSIGNED DEFAULT IFNULL(_Year, YEAR(DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'))));
    CALL `VolunteerBoardAccess`(_UserID, _ClubID, 0, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'my' AS _set, myboard AS `Board`, mymoney AS `Money`, myyear AS `Year`, DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`;
    SELECT 'actions' AS _set, a.`ActionID`, a.`Title`, a.`Place`, DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`,
           TIME_FORMAT(a.`StartTime`, '%H:%i') AS `StartTime`, DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`, TIME_FORMAT(a.`EndTime`, '%H:%i') AS `EndTime`,
           a.`Needed`, a.`LeaderUserID`, a.`LeaderName`, a.`LongTerm`, a.`WithChildren`, a.`Abroad`, a.`AbroadRegion`, a.`HigherRisk`, a.`Educational`,
           a.`Service`, a.`Status`, IF(a.`EndsOn` < mytoday, 1, 0) AS `Ended`,
           CAST(IFNULL((SELECT COUNT(*) FROM `VolunteerSignups` s WHERE s.`ActionID` = a.`ActionID` AND s.`Status` = 'signed'), 0) AS UNSIGNED) AS `Signed`,
           CAST(IFNULL((SELECT COUNT(*) FROM `VolunteerSignups` s WHERE s.`ActionID` = a.`ActionID` AND s.`Status` = 'accepted'), 0) AS UNSIGNED) AS `Accepted`,
           CAST(IFNULL((SELECT COUNT(*) FROM `VolunteerSignups` s INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
                        WHERE s.`ActionID` = a.`ActionID` AND s.`Status` = 'accepted' AND s.`ContractS3Key` IS NULL
                          AND (a.`LongTerm` = 1 OR a.`WithChildren` = 1 OR a.`Abroad` = 1 OR a.`HigherRisk` = 1 OR v.`ForeignCitizen` = 1 OR s.`WantsContract` = 1)), 0) AS UNSIGNED) AS `ContractsMissing`
        FROM `VolunteerActions` a WHERE a.`ClubID` = _ClubID
        ORDER BY a.`Status` = 'cancelled', a.`EndsOn` < mytoday, a.`StartsOn` DESC, a.`ActionID` DESC;
    SELECT 'volunteers' AS _set, v.`VolunteerID`, v.`Kind`, v.`MemberID`, v.`Name`, v.`Surname`,
           IF(myboard = 1, TIMESTAMPDIFF(YEAR, IFNULL(m.`BirthDate`, v.`BirthDate`), mytoday), NULL) AS `Age`,
           IF(myboard = 1, IF(IFNULL(m.`Sex`, '') <> '', m.`Sex`, v.`Sex`), NULL) AS `Sex`,
           IF(myboard = 1, v.`ForeignCitizen`, NULL) AS `ForeignCitizen`,
           IF(IFNULL(v.`UserID`, p.`UserID`) IS NULL, 0, 1) AS `HasAccount`,
           CAST(IFNULL((SELECT COUNT(*) FROM `VolunteerSignups` s WHERE s.`VolunteerID` = v.`VolunteerID` AND s.`Status` = 'accepted'), 0) AS UNSIGNED) AS `Actions`,
           CAST(IFNULL((SELECT SUM(h.`Minutes`) FROM `VolunteerHours` h WHERE h.`VolunteerID` = v.`VolunteerID` AND h.`Status` = 'confirmed' AND YEAR(h.`Day`) = myyear), 0) AS UNSIGNED) AS `MinutesYear`,
           CAST(IFNULL((SELECT SUM(h.`Minutes`) FROM `VolunteerHours` h WHERE h.`VolunteerID` = v.`VolunteerID` AND h.`Status` <> 'confirmed'), 0) AS UNSIGNED) AS `MinutesWaiting`
        FROM `Volunteers` v
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE v.`ClubID` = _ClubID
        ORDER BY v.`Surname`, v.`Name`, v.`VolunteerID`;
    SELECT 'requests' AS _set, c.`ConfirmationID`, c.`VolunteerID`, v.`Name`, v.`Surname`, DATE_FORMAT(c.`FromDay`, '%Y-%m-%d') AS `FromDay`,
           DATE_FORMAT(c.`ToDay`, '%Y-%m-%d') AS `ToDay`, c.`AskedByName`, DATE_FORMAT(c.`AskedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AskedAt`
        FROM `VolunteerConfirmations` c INNER JOIN `Volunteers` v ON v.`VolunteerID` = c.`VolunteerID`
        WHERE c.`ClubID` = _ClubID AND c.`Status` = 'asked' ORDER BY c.`AskedAt`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
