USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteeringMine`;
DELIMITER $$
CREATE PROCEDURE `VolunteeringMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- MOJE -> ☰ -> VIŠE -> VOLONTIRANJE (PLAN §4.28 steps 1-2, 6, 8; task 83): the open actions of my clubs, the people I may sign up
    -- (VolunteerMineFill: me, my own record, a child I am a full guardian of), their sign-ups, hours and confirmations, and the actions
    -- I LEAD (the leader enters the hours). Nothing medical, no contact, no check's answer; a child's age and consent only to whoever
    -- may act for the child. GET /volunteering/mine.
    -- Sets: people, actions, signups, hours, confirmations, leading.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `VolunteerMineFill`(_UserID);
    DROP TEMPORARY TABLE IF EXISTS `tmpVolMineClubs`;
    CREATE TEMPORARY TABLE `tmpVolMineClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpVolMineClubs` (`ClubID`) SELECT t.`ClubID` FROM `tmpVolMine` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolMineVols`;
    CREATE TEMPORARY TABLE `tmpVolMineVols` (`VolunteerID` INT UNSIGNED NOT NULL PRIMARY KEY, `Level` VARCHAR(10) NOT NULL) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpVolMineVols` (`VolunteerID`, `Level`) SELECT t.`VolunteerID`, t.`Level` FROM `tmpVolMine` t WHERE t.`VolunteerID` > 0;
    SELECT 'people' AS _set, t.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, t.`MemberID`, t.`Level`, t.`VolunteerID`,
           t.`Name`, t.`Surname`, IF(t.`BirthDate` IS NULL, 0, 1) AS `BirthKnown`, t.`Age`, t.`Consent`,
           IFNULL((SELECT v.`ForeignCitizen` FROM `Volunteers` v WHERE v.`VolunteerID` = t.`VolunteerID`), 0) AS `ForeignCitizen`
        FROM `tmpVolMine` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID`
        ORDER BY c.`ShortName`, t.`MemberID` = 0 DESC, t.`Level` = 'own' DESC, t.`Name`;
    SELECT 'actions' AS _set, a.`ActionID`, a.`ClubID`, c.`ShortName` AS `ClubName`, a.`Title`, a.`What`, a.`Expected`, a.`Place`,
           DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`, TIME_FORMAT(a.`StartTime`, '%H:%i') AS `StartTime`,
           DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`, TIME_FORMAT(a.`EndTime`, '%H:%i') AS `EndTime`,
           a.`Needed`, (SELECT CAST(COUNT(*) AS UNSIGNED) FROM `VolunteerSignups` s WHERE s.`ActionID` = a.`ActionID` AND s.`Status` = 'accepted') AS `Accepted`,
           a.`LeaderName`, a.`LongTerm`, a.`WithChildren`, a.`Abroad`, a.`AbroadRegion`, a.`MinorsAccompanied`, a.`HigherRisk`, a.`Educational`,
           a.`Service`, a.`Status`, IF(a.`LeaderUserID` = _UserID, 1, 0) AS `Leader`
        FROM `VolunteerActions` a INNER JOIN `tmpVolMineClubs` k ON k.`ClubID` = a.`ClubID`
        INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
        WHERE a.`Status` = 'open' AND a.`EndsOn` >= mytoday
        ORDER BY a.`StartsOn`, a.`ActionID`;
    -- the sign-ups' reasons for a written contract: VolunteerSignupFill's order (volunteerRules.ts contractReasons)
    SELECT 'signups' AS _set, s.`SignupID`, s.`ActionID`, s.`VolunteerID`, s.`Status`, s.`DecideNote`, a.`ClubID`, a.`Title`,
           DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`, DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`, a.`Status` AS `ActionStatus`,
           CONCAT_WS(',', IF(a.`LongTerm` = 1, 'long', NULL), IF(a.`WithChildren` = 1, 'children', NULL), IF(a.`Abroad` = 1, 'abroad', NULL),
                     IF(a.`HigherRisk` = 1, 'risk', NULL), IF(v.`ForeignCitizen` = 1, 'foreign', NULL), IF(s.`WantsContract` = 1, 'asked', NULL)) AS `Reasons`,
           DATE_FORMAT(s.`ContractSignedOn`, '%Y-%m-%d') AS `ContractSigned`,
           (SELECT CAST(IFNULL(SUM(h.`Minutes`), 0) AS UNSIGNED) FROM `VolunteerHours` h WHERE h.`SignupID` = s.`SignupID` AND h.`Status` = 'confirmed') AS `Minutes`
        FROM `tmpVolMineVols` m
        INNER JOIN `VolunteerSignups` s ON s.`VolunteerID` = m.`VolunteerID`
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID`
        INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
        WHERE s.`Status` IN ('signed', 'accepted') OR a.`EndsOn` >= mytoday - INTERVAL 1 YEAR
        ORDER BY a.`StartsOn` DESC, s.`SignupID`;
    SELECT 'hours' AS _set, h.`HoursID`, h.`VolunteerID`, h.`ActionID`, a.`Title`, DATE_FORMAT(h.`Day`, '%Y-%m-%d') AS `Day`,
           TIME_FORMAT(h.`FromTime`, '%H:%i') AS `FromTime`, TIME_FORMAT(h.`ToTime`, '%H:%i') AS `ToTime`, h.`Minutes`, h.`Status`,
           h.`ConfirmedHow`, h.`DisputeReason`, h.`EnteredByName`, m.`Level`
        FROM `tmpVolMineVols` m
        INNER JOIN `VolunteerHours` h ON h.`VolunteerID` = m.`VolunteerID`
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID`
        WHERE h.`Status` <> 'confirmed' OR h.`Day` >= MAKEDATE(YEAR(mytoday) - 1, 1)
        ORDER BY h.`Status` = 'entered' DESC, h.`Day` DESC, h.`FromTime` DESC;
    SELECT 'confirmations' AS _set, c.`ConfirmationID`, c.`VolunteerID`, c.`Status`, DATE_FORMAT(c.`FromDay`, '%Y-%m-%d') AS `FromDay`,
           DATE_FORMAT(c.`ToDay`, '%Y-%m-%d') AS `ToDay`, c.`Minutes`, DATE_FORMAT(c.`AskedAt`, '%Y-%m-%d') AS `AskedOn`,
           DATE_FORMAT(CONVERT_TZ(c.`IssuedAt`, 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') AS `IssuedOn`
        FROM `tmpVolMineVols` m INNER JOIN `VolunteerConfirmations` c ON c.`VolunteerID` = m.`VolunteerID`
        ORDER BY c.`ConfirmationID` DESC;
    SELECT 'leading' AS _set, a.`ActionID`, a.`ClubID`, c.`ShortName` AS `ClubName`, a.`Title`, DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`,
           DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`, a.`Status`,
           (SELECT CAST(COUNT(*) AS UNSIGNED) FROM `VolunteerSignups` s WHERE s.`ActionID` = a.`ActionID` AND s.`Status` = 'accepted') AS `Accepted`,
           (SELECT CAST(COUNT(*) AS UNSIGNED) FROM `VolunteerHours` h WHERE h.`ActionID` = a.`ActionID` AND h.`Status` <> 'confirmed') AS `HoursOpen`
        FROM `VolunteerActions` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` AND c.`Status` IN ('active', 'paused')
        WHERE a.`LeaderUserID` = _UserID AND a.`Status` <> 'cancelled' AND a.`EndsOn` >= mytoday - INTERVAL 60 DAY
        ORDER BY a.`StartsOn`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolMine`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolMineClubs`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolMineVols`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
