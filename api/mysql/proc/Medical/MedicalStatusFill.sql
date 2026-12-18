USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalStatusFill`;
DELIMITER $$
CREATE PROCEDURE `MedicalStatusFill`(
    IN _ClubID INT UNSIGNED,        -- 0 = the members of any club (MedicalMine, the daily step)
    IN _AsOf   DATE                 -- Zagreb's day the status is for (NULL = today)
)
MyProc:BEGIN
    -- sensitive-source: fills tmpMedStatus from MedicalChecks for the members in tmpMedMembers; every caller logs (or is exempt and says why)
    -- THE STATUS OF A MEMBER'S MEDICAL CERTIFICATE (PLAN §4.11 steps 1, 2 and 4; task 20) -- THE ONE PLACE it is worked
    -- out (medicalRules.ts medicalStatus is its twin), for the members in tmpMedMembers (MemberID), into tmpMedStatus:
    --   Months     THE INTERVAL NOW: the shortest MedicalMonths of the sections of the member's current stays (open
    --              MemberGroups rows in active groups of the current season); none -> the club's shortest active
    --              section's; none -> 12 (MEDICAL_DEFAULT_MONTHS). A new check's "fit until" is worked out with it.
    --   the CURRENT CHECK = the latest ExamDate (then the highest id): DaysLeft = FitUntil - AsOf (in days)
    --              DaysLeft < 0 -> expired (bad) | DaysLeft <= 30 -> expiring (warn; 0 = the last valid day) | else
    --              valid (ok)
    --   NO CHECK   -> missing, with DueBy = JoinedDate + 1 month ("potrebna do ..."): warn while AsOf <= DueBy (the
    --              grace month), bad after it or with no joining date (DueBy NULL)
    --   Unconfirmed     the current check was entered by a guardian / the member and staff have not confirmed it
    --   ConsentMissing  the current check is a minor's and the guardian's consent form was not ticked
    -- Internal: no result set. A caller that RETURNS any of it calls SensitiveAccessLogAdd (or is exempt and says why).
    DECLARE myasof DATE DEFAULT IFNULL(_AsOf, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DROP TEMPORARY TABLE IF EXISTS `tmpMedStatus`;
    CREATE TEMPORARY TABLE `tmpMedStatus` (
        `MemberID`        INT UNSIGNED NOT NULL PRIMARY KEY,
        `ClubID`          INT UNSIGNED NOT NULL,
        `Months`          TINYINT UNSIGNED NOT NULL DEFAULT 12,
        `CheckID`         INT UNSIGNED NULL,
        `ExamDate`        DATE NULL,
        `FitUntil`        DATE NULL,
        `DueBy`           DATE NULL,
        `DaysLeft`        INT NULL,
        `Status`          VARCHAR(10) NOT NULL DEFAULT 'missing',
        `Icon`            VARCHAR(4) NOT NULL DEFAULT 'bad',
        `EnteredBy`       VARCHAR(10) NULL,
        `Unconfirmed`     TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `ConsentMissing`  TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpMedStatus` (`MemberID`, `ClubID`)
        SELECT m.`MemberID`, m.`ClubID` FROM `tmpMedMembers` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        WHERE IFNULL(_ClubID, 0) = 0 OR m.`ClubID` = _ClubID;
    UPDATE `tmpMedStatus` t SET t.`Months` = IFNULL(
        (SELECT MIN(s.`MedicalMonths`) FROM `MemberGroups` mg
            INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` AND g.`Active` = 1
            INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID` AND sn.`IsCurrent` = 1
            INNER JOIN `Sections` s ON s.`SectionID` = g.`SectionID`
            WHERE mg.`MemberID` = t.`MemberID` AND mg.`ToDate` IS NULL),
        IFNULL((SELECT MIN(s.`MedicalMonths`) FROM `Sections` s WHERE s.`ClubID` = t.`ClubID` AND s.`Active` = 1), 12));
    UPDATE `tmpMedStatus` t SET t.`CheckID` =
        (SELECT c.`MedicalCheckID` FROM `MedicalChecks` c WHERE c.`MemberID` = t.`MemberID` ORDER BY c.`ExamDate` DESC, c.`MedicalCheckID` DESC LIMIT 1);
    UPDATE `tmpMedStatus` t INNER JOIN `MedicalChecks` c ON c.`MedicalCheckID` = t.`CheckID`
        SET t.`ExamDate` = c.`ExamDate`, t.`FitUntil` = c.`FitUntil`, t.`EnteredBy` = c.`EnteredBy`,
            t.`Unconfirmed` = IF(c.`EnteredBy` <> 'staff' AND c.`ConfirmedAt` IS NULL, 1, 0),
            t.`ConsentMissing` = IF(c.`GuardianConsent` = 0, 1, 0),
            t.`DaysLeft` = DATEDIFF(c.`FitUntil`, myasof);
    UPDATE `tmpMedStatus` t
        SET t.`Status` = IF(t.`DaysLeft` < 0, 'expired', IF(t.`DaysLeft` <= 30, 'expiring', 'valid')),
            t.`Icon` = IF(t.`DaysLeft` < 0, 'bad', IF(t.`DaysLeft` <= 30, 'warn', 'ok'))
        WHERE t.`CheckID` IS NOT NULL;
    UPDATE `tmpMedStatus` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        SET t.`DueBy` = DATE_ADD(m.`JoinedDate`, INTERVAL 1 MONTH)
        WHERE t.`CheckID` IS NULL AND m.`JoinedDate` IS NOT NULL;
    UPDATE `tmpMedStatus` t
        SET t.`Status` = 'missing', t.`DaysLeft` = IF(t.`DueBy` IS NULL, NULL, DATEDIFF(t.`DueBy`, myasof)),
            t.`Icon` = IF(t.`DueBy` IS NOT NULL AND t.`DueBy` >= myasof, 'warn', 'bad')
        WHERE t.`CheckID` IS NULL;
END $$

DELIMITER ;
