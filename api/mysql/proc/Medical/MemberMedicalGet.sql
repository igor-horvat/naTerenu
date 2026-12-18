USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberMedicalGet`;
DELIMITER $$
CREATE PROCEDURE `MemberMedicalGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Session  CHAR(36)           -- the token's jti (the log's app)
)
MyProc:BEGIN
    -- ONE MEMBER'S MEDICAL CERTIFICATE (PLAN §4.11 steps 3-4, §3.3 step 5 "potrebna do ..."; task 20): the status, the
    -- exams with their dates, who entered and confirmed each -- for the member's own adults (own / full: the child's page,
    -- NOT LOGGED) and for staff (the president, the secretary, a coach of the member's group: LOGGED as 'view' / 'member').
    -- Who: MedicalMemberAccess (117501 / 117871 / 117872 are 403s). Sets: MemberMedicalSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myview VARCHAR(10) DEFAULT '';
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberMedicalGet: ', IFNULL(@myerr, '')), 100));
        SELECT 117889 AS exit_code;
    END;
    CALL `MedicalMemberAccess`(_UserID, _MemberID, mycode, myview, myrole, myclub, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myview = 'staff' THEN
        CALL `SensitiveSubjectsReset`();
        INSERT INTO `tmpSensSubjects` (`MemberID`) VALUES (_MemberID);
        CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'medical', 'view', 'member', NULL, NULL, NULL, _Session);
    END IF;
    CALL `MemberMedicalSets`(_UserID, _MemberID, myview, myrole, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
