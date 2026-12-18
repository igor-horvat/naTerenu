USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberMedicalSets`;
DELIMITER $$
CREATE PROCEDURE `MemberMedicalSets`(
    IN _UserID    INT UNSIGNED,
    IN _MemberID  INT UNSIGNED,
    IN _View      VARCHAR(10),      -- MedicalMemberAccess's answers
    IN _Role      VARCHAR(20),
    IN _WriteCode INT
)
MyProc:BEGIN
    -- sensitive-source: selects one member's MedicalChecks to the client; every caller has decided the access and logs a staff caller
    -- ONE MEMBER'S MEDICAL PAGE (task 20), the same sets for MemberMedicalGet and after every write (MedicalCheckSave /
    -- Confirm / Delete), so a write is not followed by a second, separately logged read:
    --   member  { MemberID, ClubID, ClubName, Name, Surname, JoinedDate, LeftDate, IsMinor }
    --   status  { Status, Icon, ExamDate, FitUntil, DueBy, DaysLeft, Months, Unconfirmed, ConsentMissing } (MedicalStatusFill)
    --   checks  the exams, newest first (at most 12): dates, the interval, Shortened, the consent tick, who entered it (staff
    --           / guardian / self, the name) and who confirmed it; Mine = the caller entered it
    --   my      { View, Role, CanWrite, WriteCode, CanConfirm }
    -- ONLY DATES AND A TICK leave here: there is nothing else to leave (MedicalChecks has no other column).
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `MedicalMembersReset`();
    INSERT INTO `tmpMedMembers` (`MemberID`) VALUES (_MemberID);
    CALL `MedicalStatusFill`(0, mytoday);
    SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, m.`Name`, m.`Surname`, m.`JoinedDate`, m.`LeftDate`,
        IF(m.`BirthDate` IS NULL OR DATE_ADD(m.`BirthDate`, INTERVAL 18 YEAR) > mytoday, 1, 0) AS `IsMinor`
        FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID;
    SELECT 'status' AS _set, t.`Status`, t.`Icon`, t.`ExamDate`, t.`FitUntil`, t.`DueBy`, t.`DaysLeft`, t.`Months`, t.`Unconfirmed`, t.`ConsentMissing`
        FROM `tmpMedStatus` t WHERE t.`MemberID` = _MemberID;
    SELECT 'checks' AS _set, c.`MedicalCheckID`, c.`ExamDate`, c.`FitUntil`, c.`IntervalMonths`,
        IF(c.`FitUntil` < DATE_SUB(DATE_ADD(c.`ExamDate`, INTERVAL c.`IntervalMonths` MONTH), INTERVAL 1 DAY), 1, 0) AS `Shortened`,
        c.`GuardianConsent`, c.`EnteredBy`, c.`EnteredRole`, c.`EnteredByName`, c.`EnteredAt`, c.`ChangedAt`,
        c.`ConfirmedByName`, c.`ConfirmedAt`, IF(c.`EnteredByUserID` = _UserID, 1, 0) AS `Mine`
        FROM `MedicalChecks` c WHERE c.`MemberID` = _MemberID
        ORDER BY c.`ExamDate` DESC, c.`MedicalCheckID` DESC LIMIT 12;
    SELECT 'my' AS _set, _View AS `View`, _Role AS `Role`, IF(_WriteCode = 0, 1, 0) AS `CanWrite`, _WriteCode AS `WriteCode`,
        IF(_View = 'staff' AND _WriteCode = 0, 1, 0) AS `CanConfirm`;
END $$

DELIMITER ;
