USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalCheckConfirm`;
DELIMITER $$
CREATE PROCEDURE `MedicalCheckConfirm`(
    IN _UserID  INT UNSIGNED,
    IN _CheckID INT UNSIGNED,
    IN _Session CHAR(36)
)
MyProc:BEGIN
    -- STAFF CONFIRM A GUARDIAN'S (OR THE MEMBER'S) ENTRY FROM THE PAPER (PLAN §4.11 step 3; task 20): "unio roditelj"
    -- goes. Staff only (MedicalMemberAccess View 'staff'; a parent 117871-style refusal is 117876), the entry must be a
    -- guardian's / the member's and not yet confirmed (117877). LOGGED: change, context 'check'. Sets: MemberMedicalSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myview VARCHAR(10) DEFAULT '';
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    DECLARE myentered VARCHAR(10) DEFAULT '';
    DECLARE myconfirmed DATETIME DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MedicalCheckConfirm: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    SELECT c.`MemberID`, c.`EnteredBy`, c.`ConfirmedAt` INTO mymember, myentered, myconfirmed FROM `MedicalChecks` c WHERE c.`MedicalCheckID` = _CheckID;
    IF mymember = 0 THEN
        SELECT 117875 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MedicalMemberAccess`(_UserID, mymember, mycode, myview, myrole, myclub, mywc);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117501, 117875, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF myview <> 'staff' THEN
        SELECT 117876 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 AND mywc <> 117879 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF myentered = 'staff' OR myconfirmed IS NOT NULL THEN
        SELECT 117877 AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    UPDATE `MedicalChecks` SET `ConfirmedByUserID` = _UserID, `ConfirmedByName` = myname, `ConfirmedAt` = NOW() WHERE `MedicalCheckID` = _CheckID;
    CALL `SensitiveSubjectsReset`();
    INSERT INTO `tmpSensSubjects` (`MemberID`) VALUES (mymember);
    CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'medical', 'change', 'check', NULL, NULL, NULL, _Session);
    COMMIT;
    SELECT 'result' AS _set, _CheckID AS `MedicalCheckID`, mymember AS `MemberID`, myclub AS `ClubID`;
    CALL `MemberMedicalSets`(_UserID, mymember, myview, myrole, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
