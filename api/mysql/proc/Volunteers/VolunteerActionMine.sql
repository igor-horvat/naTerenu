USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerActionMine`;
DELIMITER $$
CREATE PROCEDURE `VolunteerActionMine`(
    IN _UserID   INT UNSIGNED,
    IN _ActionID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE ACTION IN THE APP (PLAN §4.28 steps 1-2, 6; task 83): what, when, where, how many, what is expected, and for each person I may
    -- sign up (VolunteerMineFill) their sign-up here. The action's LEADER also gets the volunteers on it (names only) and their hours,
    -- to enter and correct them. Who: a person of the action's club (as VolunteerMineFill finds) or its leader (118302 otherwise).
    -- GET /volunteering/actions/:id.
    -- Codes: 118302 (a 403). Sets: action, people, volunteers (the leader's), hours (the leader's).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myleader TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT a.`ClubID`, IF(a.`LeaderUserID` = _UserID, 1, 0) INTO myclub, myleader FROM `VolunteerActions` a
        INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` AND c.`Status` IN ('active', 'paused')
        WHERE a.`ActionID` = _ActionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118302 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerMineFill`(_UserID);
    IF myleader = 0 AND NOT EXISTS (SELECT 1 FROM `tmpVolMine` t WHERE t.`ClubID` = myclub) THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpVolMine`;
        SELECT 118302 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'action' AS _set, a.`ActionID`, a.`ClubID`, c.`ShortName` AS `ClubName`, a.`Title`, a.`What`, a.`Expected`, a.`Place`,
           DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`, TIME_FORMAT(a.`StartTime`, '%H:%i') AS `StartTime`,
           DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`, TIME_FORMAT(a.`EndTime`, '%H:%i') AS `EndTime`,
           a.`Needed`, (SELECT CAST(COUNT(*) AS UNSIGNED) FROM `VolunteerSignups` s WHERE s.`ActionID` = a.`ActionID` AND s.`Status` = 'accepted') AS `Accepted`,
           a.`LeaderName`, a.`LongTerm`, a.`WithChildren`, a.`Abroad`, a.`AbroadRegion`, a.`MinorsAccompanied`, a.`HigherRisk`, a.`Educational`,
           a.`Service`, a.`Status`, a.`CancelReason`, myleader AS `Leader`
        FROM `VolunteerActions` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` WHERE a.`ActionID` = _ActionID;
    SELECT 'people' AS _set, t.`MemberID`, t.`Level`, t.`VolunteerID`, t.`Name`, t.`Surname`, IF(t.`BirthDate` IS NULL, 0, 1) AS `BirthKnown`,
           t.`Age`, t.`Consent`, IFNULL(v.`ForeignCitizen`, 0) AS `ForeignCitizen`,
           IFNULL(s.`SignupID`, 0) AS `SignupID`, IFNULL(s.`Status`, '') AS `Status`, IFNULL(s.`DecideNote`, '') AS `DecideNote`,
           DATE_FORMAT(s.`ContractSignedOn`, '%Y-%m-%d') AS `ContractSigned`, IFNULL(s.`WantsContract`, 0) AS `WantsContract`,
           IF(s.`SignupID` IS NULL, 0, (SELECT CAST(IFNULL(SUM(h.`Minutes`), 0) AS UNSIGNED) FROM `VolunteerHours` h WHERE h.`SignupID` = s.`SignupID` AND h.`Status` = 'confirmed')) AS `Minutes`
        FROM `tmpVolMine` t
        LEFT JOIN `Volunteers` v ON v.`VolunteerID` = t.`VolunteerID`
        LEFT JOIN `VolunteerSignups` s ON s.`ActionID` = _ActionID AND s.`VolunteerID` = t.`VolunteerID` AND t.`VolunteerID` > 0
        WHERE t.`ClubID` = myclub
        ORDER BY t.`MemberID` = 0 DESC, t.`Level` = 'own' DESC, t.`Name`;
    SELECT 'volunteers' AS _set, s.`SignupID`, s.`VolunteerID`, s.`Status`, v.`Name`, v.`Surname`,
           IF(TIMESTAMPDIFF(YEAR, IFNULL(m.`BirthDate`, v.`BirthDate`), mytoday) < 15, 1, 0) AS `Under15`,
           (SELECT CAST(IFNULL(SUM(h.`Minutes`), 0) AS UNSIGNED) FROM `VolunteerHours` h WHERE h.`SignupID` = s.`SignupID`) AS `Minutes`
        FROM `VolunteerSignups` s INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        WHERE myleader = 1 AND s.`ActionID` = _ActionID AND s.`Status` IN ('signed', 'accepted', 'removed')
        ORDER BY s.`Status` = 'accepted' DESC, v.`Surname`, v.`Name`;
    SELECT 'hours' AS _set, h.`HoursID`, h.`SignupID`, h.`VolunteerID`, DATE_FORMAT(h.`Day`, '%Y-%m-%d') AS `Day`, TIME_FORMAT(h.`FromTime`, '%H:%i') AS `FromTime`,
           TIME_FORMAT(h.`ToTime`, '%H:%i') AS `ToTime`, h.`Minutes`, h.`Status`, h.`ConfirmedHow`, h.`DisputeReason`
        FROM `VolunteerHours` h WHERE myleader = 1 AND h.`ActionID` = _ActionID
        ORDER BY h.`Day` DESC, h.`FromTime` DESC;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolMine`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
