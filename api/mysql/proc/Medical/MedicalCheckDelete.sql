USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalCheckDelete`;
DELIMITER $$
CREATE PROCEDURE `MedicalCheckDelete`(
    IN _UserID  INT UNSIGNED,
    IN _CheckID INT UNSIGNED,
    IN _Session CHAR(36)
)
MyProc:BEGIN
    -- AN EXAM RECORDED BY MISTAKE GOES (task 20; health data is kept no longer than needed): staff any exam of a member
    -- they see (LOGGED: delete, context 'check'); a parent only their OWN UNCONFIRMED entry (117876). The row is deleted:
    -- the log keeps that it was, never what it said. ClubWriteCheck's codes. Sets: result, then MemberMedicalSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myview VARCHAR(10) DEFAULT '';
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    DECLARE myentered VARCHAR(10) DEFAULT '';
    DECLARE myenteredby INT UNSIGNED DEFAULT NULL;
    DECLARE myconfirmed DATETIME DEFAULT NULL;
    DECLARE mystatuswc INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MedicalCheckDelete: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    SELECT c.`MemberID`, c.`EnteredBy`, c.`EnteredByUserID`, c.`ConfirmedAt` INTO mymember, myentered, myenteredby, myconfirmed
        FROM `MedicalChecks` c WHERE c.`MedicalCheckID` = _CheckID;
    IF mymember = 0 THEN
        SELECT 117875 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalMemberAccess`(_UserID, mymember, mycode, myview, myrole, myclub, mywc);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117501, 117875, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: law: health data entered by mistake can always be removed
    CALL `ClubWriteCheck`(myclub, mystatuswc);
    IF mystatuswc <> 0 THEN
        SELECT mystatuswc AS exit_code; LEAVE MyProc;
    END IF;
    IF myview = 'parent' AND (myentered = 'staff' OR NOT (myenteredby <=> _UserID) OR myconfirmed IS NOT NULL) THEN
        SELECT 117876 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    DELETE FROM `MedicalChecks` WHERE `MedicalCheckID` = _CheckID;
    IF myview = 'staff' THEN
        CALL `SensitiveSubjectsReset`();
        INSERT INTO `tmpSensSubjects` (`MemberID`) VALUES (mymember);
        CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'medical', 'delete', 'check', NULL, NULL, NULL, _Session);
    END IF;
    COMMIT;
    SELECT 'result' AS _set, _CheckID AS `MedicalCheckID`, mymember AS `MemberID`, myclub AS `ClubID`;
    CALL `MemberMedicalSets`(_UserID, mymember, myview, myrole, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
