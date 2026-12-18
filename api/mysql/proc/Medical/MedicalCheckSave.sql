USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalCheckSave`;
DELIMITER $$
CREATE PROCEDURE `MedicalCheckSave`(
    IN _UserID          INT UNSIGNED,
    IN _MemberID        INT UNSIGNED,
    IN _CheckID         INT UNSIGNED,     -- 0 = a new exam; else the one to change
    IN _ExamDate        DATE,
    IN _FitUntil        DATE,             -- NULL = worked out (ExamDate + the interval - 1 day); earlier = shortened
    IN _GuardianConsent TINYINT UNSIGNED, -- a minor at the exam: 1 the guardian's consent form was handed in, 0 not
    IN _Session         CHAR(36)
)
MyProc:BEGIN
    -- RECORDING A MEDICAL CHECK (PLAN §4.11 step 3; task 20): the exam's date; "fit until" worked out from the member's
    -- interval NOW (MedicalStatusFill's Months) and possibly SHORTENED (never longer: 117874); for a minor at the exam
    -- (no birth date = a minor) the tick that the guardian's consent form was handed in; NOTHING ELSE -- no diagnosis, no
    -- restriction, no text, no scan: the table has no such column.
    --   STAFF   (the president, the secretary, a coach of the member's group; MedicalMemberAccess) record and change any
    --           exam; what they save is CONFIRMED by them (they have the paper). LOGGED: create / change, context 'check'.
    --   PARENT  (own / full; the club active) records an exam -> EnteredBy guardian / self, "unio roditelj" until staff
    --           confirm (MedicalCheckConfirm); changes only their OWN UNCONFIRMED entry (117876). Not logged (own child).
    -- 117873 the exam day in the future or more than 5 years back; 117875 no such exam of this member (a 403); 117879 the
    -- member left; ClubWriteCheck's codes. One transaction. Sets: result { MedicalCheckID, Created }, then MemberMedicalSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myview VARCHAR(10) DEFAULT '';
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myclub, mycheck INT UNSIGNED DEFAULT 0;
    DECLARE mymonths TINYINT UNSIGNED DEFAULT 12;
    DECLARE myauto, myfit, mybirth DATE DEFAULT NULL;
    DECLARE myminor, myconsent, mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE myentered VARCHAR(10) DEFAULT '';
    DECLARE myenteredby INT UNSIGNED DEFAULT NULL;
    DECLARE myconfirmed DATETIME DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MedicalCheckSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    CALL `MedicalMemberAccess`(_UserID, _MemberID, mycode, myview, myrole, myclub, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF _ExamDate IS NULL OR _ExamDate > mytoday OR _ExamDate < DATE_SUB(mytoday, INTERVAL 5 YEAR) THEN
        SELECT 117873 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_CheckID, 0) > 0 THEN
        SELECT c.`MedicalCheckID`, c.`EnteredBy`, c.`EnteredByUserID`, c.`ConfirmedAt` INTO mycheck, myentered, myenteredby, myconfirmed
            FROM `MedicalChecks` c WHERE c.`MedicalCheckID` = _CheckID AND c.`MemberID` = _MemberID LIMIT 1;
        IF mycheck = 0 THEN
            SELECT 117875 AS exit_code; LEAVE MyProc;
        END IF;
        IF myview = 'parent' AND (myentered = 'staff' OR NOT (myenteredby <=> _UserID) OR myconfirmed IS NOT NULL) THEN
            SELECT 117876 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    -- the interval now, and what "fit until" works out to
    CALL `MedicalMembersReset`();
    INSERT INTO `tmpMedMembers` (`MemberID`) VALUES (_MemberID);
    CALL `MedicalStatusFill`(myclub, mytoday);
    SET mymonths = IFNULL((SELECT t.`Months` FROM `tmpMedStatus` t WHERE t.`MemberID` = _MemberID), 12);
    SET myauto = DATE_SUB(DATE_ADD(_ExamDate, INTERVAL mymonths MONTH), INTERVAL 1 DAY);
    SET myfit = IFNULL(_FitUntil, myauto);
    IF myfit < _ExamDate OR myfit > myauto THEN
        SELECT 117874 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`BirthDate` INTO mybirth FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
    SET myminor = IF(mybirth IS NULL OR DATE_ADD(mybirth, INTERVAL 18 YEAR) > _ExamDate, 1, 0);
    SET myconsent = IF(IFNULL(_GuardianConsent, 0) = 1, 1, 0);
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    IF mycheck = 0 THEN
        INSERT INTO `MedicalChecks` (`ClubID`, `MemberID`, `ExamDate`, `FitUntil`, `IntervalMonths`, `GuardianConsent`, `EnteredBy`, `EnteredRole`,
                                     `EnteredByUserID`, `EnteredByName`, `ConfirmedByUserID`, `ConfirmedByName`, `ConfirmedAt`)
            VALUES (myclub, _MemberID, _ExamDate, myfit, mymonths, IF(myminor = 1, myconsent, NULL),
                    IF(myview = 'staff', 'staff', IF(myrole = 'self', 'self', 'guardian')), myrole, _UserID, myname,
                    IF(myview = 'staff', _UserID, NULL), IF(myview = 'staff', myname, ''), IF(myview = 'staff', NOW(), NULL));
        SET mycheck = LAST_INSERT_ID(), mycreated = 1;
    ELSE
        UPDATE `MedicalChecks` SET `ExamDate` = _ExamDate, `FitUntil` = myfit, `IntervalMonths` = mymonths,
                `GuardianConsent` = IF(myminor = 1, myconsent, NULL), `ChangedAt` = NOW(),
                `ConfirmedByUserID` = IF(myview = 'staff', _UserID, `ConfirmedByUserID`),
                `ConfirmedByName` = IF(myview = 'staff', myname, `ConfirmedByName`),
                `ConfirmedAt` = IF(myview = 'staff', NOW(), `ConfirmedAt`)
            WHERE `MedicalCheckID` = mycheck;
    END IF;
    IF myview = 'staff' THEN
        CALL `SensitiveSubjectsReset`();
        INSERT INTO `tmpSensSubjects` (`MemberID`) VALUES (_MemberID);
        CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'medical', IF(mycreated = 1, 'create', 'change'), 'check', NULL, NULL, NULL, _Session);
    END IF;
    COMMIT;
    SELECT 'result' AS _set, mycheck AS `MedicalCheckID`, mycreated AS `Created`, myclub AS `ClubID`;
    CALL `MemberMedicalSets`(_UserID, _MemberID, myview, myrole, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
