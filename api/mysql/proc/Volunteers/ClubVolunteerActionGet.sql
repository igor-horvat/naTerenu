USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerActionGet`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerActionGet`(
    IN _UserID   INT UNSIGNED,
    IN _ActionID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE ACTION FOR THE BOARD AND ITS LEADER (PLAN §4.28 steps 1-7; task 83; VolunteerActionAccess): the board (the president, the
    -- secretary) sees everything below; the treasurer reads it and the costs; THE LEADER the names, the statuses, the contract's
    -- state and the hours -- never an age, the age rule's answer or the child-work answer (NULL for them).
    -- Sets: my { Board, Leader, Money }, action [the action], signups [VolunteerSignupFill + the names, who signed up and when, the
    -- decision; Reasons = why a written contract is required], hours [every entry], costs [Money only: the Blagajna entries tied to
    -- this action, a storno marked].
    -- GET /volunteer-actions/:id. Codes: 118302 (a 403) | 117401.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleader, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `VolunteerActionAccess`(_UserID, _ActionID, 0, mycode, myclub, myboard, myleader, mymoney);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerSignupFill`(_ActionID, 0, myboard);
    SELECT 'my' AS _set, myboard AS `Board`, myleader AS `Leader`, mymoney AS `Money`, DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`;
    SELECT 'action' AS _set, a.`ActionID`, a.`ClubID`, c.`ShortName` AS `ClubName`, a.`Title`, a.`What`, a.`Expected`, a.`Place`,
           DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`, TIME_FORMAT(a.`StartTime`, '%H:%i') AS `StartTime`,
           DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`, TIME_FORMAT(a.`EndTime`, '%H:%i') AS `EndTime`, a.`Needed`,
           a.`LeaderUserID`, a.`LeaderName`, a.`LongTerm`, a.`WithChildren`, a.`Abroad`, a.`AbroadRegion`, a.`MinorsAccompanied`, a.`HigherRisk`,
           a.`Educational`, a.`EduBasis`, a.`Service`, a.`Status`, a.`CancelReason`, a.`CreatedByName`,
           DATE_FORMAT(a.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`, IF(a.`EndsOn` < mytoday, 1, 0) AS `Ended`
        FROM `VolunteerActions` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` WHERE a.`ActionID` = _ActionID;
    SELECT 'signups' AS _set, t.`SignupID`, t.`VolunteerID`, v.`Kind`, v.`Name`, v.`Surname`, t.`Status`, t.`Reasons`, t.`ContractSigned`,
           s.`ContractName`, s.`WantsContract`, s.`SignedByName`, DATE_FORMAT(s.`SignedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `SignedAt`,
           s.`DecidedByName`, DATE_FORMAT(s.`DecidedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `DecidedAt`, s.`DecideNote`,
           IF(myboard = 1, t.`Age`, NULL) AS `Age`, IF(myboard = 1, t.`AgeCode`, NULL) AS `AgeCode`,
           IF(myboard = 1, t.`ChildWorkOk`, NULL) AS `ChildWorkOk`, t.`HasAccount`,
           CAST(IFNULL((SELECT SUM(h.`Minutes`) FROM `VolunteerHours` h WHERE h.`SignupID` = t.`SignupID` AND h.`Status` = 'confirmed'), 0) AS UNSIGNED) AS `MinutesConfirmed`,
           CAST(IFNULL((SELECT SUM(h.`Minutes`) FROM `VolunteerHours` h WHERE h.`SignupID` = t.`SignupID` AND h.`Status` <> 'confirmed'), 0) AS UNSIGNED) AS `MinutesWaiting`
        FROM `tmpVolSignups` t
        INNER JOIN `VolunteerSignups` s ON s.`SignupID` = t.`SignupID`
        INNER JOIN `Volunteers` v ON v.`VolunteerID` = t.`VolunteerID`
        ORDER BY FIELD(t.`Status`, 'signed', 'accepted', 'declined', 'withdrawn', 'removed', 'cancelled'), v.`Surname`, v.`Name`;
    SELECT 'hours' AS _set, h.`HoursID`, h.`SignupID`, h.`VolunteerID`, DATE_FORMAT(h.`Day`, '%Y-%m-%d') AS `Day`, TIME_FORMAT(h.`FromTime`, '%H:%i') AS `From`,
           TIME_FORMAT(h.`ToTime`, '%H:%i') AS `To`, h.`Minutes`, h.`Status`, h.`ConfirmedHow`, h.`DisputeReason`, h.`EnteredByName`,
           h.`ConfirmedByName`, DATE_FORMAT(h.`ConfirmedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmedAt`
        FROM `VolunteerHours` h WHERE h.`ActionID` = _ActionID ORDER BY h.`Day` DESC, h.`FromTime`, h.`HoursID`;
    SELECT 'costs' AS _set, k.`CostID`, k.`VolunteerID`, k.`Kind`, e.`EntryID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `Day`, e.`AmountCents`,
           e.`DocumentNo`, IF(e.`StornoByEntryID` IS NULL, 0, 1) AS `Stornoed`
        FROM `VolunteerCosts` k INNER JOIN `TreasuryEntries` e ON e.`EntryID` = k.`EntryID`
        WHERE k.`ActionID` = _ActionID AND mymoney = 1 ORDER BY e.`EntryDate`, e.`EntryID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolSignups`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
