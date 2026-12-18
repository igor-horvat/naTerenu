USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminGuardianRemove`;
DELIMITER $$
CREATE PROCEDURE `AdminGuardianRemove`(
    IN _AdminUserID INT UNSIGNED,
    IN _GuardianID  INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN removes a link, a GUARDIAN'S included (PLAN §3.2 step 4: one guardian cannot
    -- remove another -- e.g. a court took a parent's rights away and the other parent wrote to
    -- us). Users.Role = 0 only; the API audits it (AdminActions 'guardian.remove'). The
    -- secretary's route, on a written request, is task 10.
    -- Codes: 115203 not our admin | 117305 no such active link | 117310 rolled back.
    -- Sets: removed { GuardianID, PersonID, UserID, Level, PersonErased, PhotoKey }, alerts.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mychild INT UNSIGNED DEFAULT 0;
    DECLARE myadult INT UNSIGNED DEFAULT 0;
    DECLARE mytargetlevel VARCHAR(10) DEFAULT '';
    DECLARE myerased TINYINT UNSIGNED DEFAULT 0;
    DECLARE myphoto VARCHAR(255) DEFAULT NULL;
    DECLARE mychildname VARCHAR(101) DEFAULT '';
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminGuardianRemove: ', IFNULL(@myerr, '')), 100));
        SELECT 117310 AS exit_code;
    END;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT g.`ChildPersonID`, g.`AdultUserID`, g.`Level` INTO mychild, myadult, mytargetlevel
        FROM `Guardians` g WHERE g.`GuardianID` = _GuardianID AND g.`EndedAt` IS NULL LIMIT 1;
    IF IFNULL(mychild, 0) = 0 THEN
        SELECT 117305 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)) INTO mychildname FROM `Persons` p WHERE p.`PersonID` = mychild;
    START TRANSACTION;
    CALL `GuardianEnd`(_GuardianID, _AdminUserID, myerased, myphoto);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        VALUES (myadult, NULL, 'guardian_removed', mychild, LEFT(mychildname, 255));
    SET mynotif = LAST_INSERT_ID();
    COMMIT;
    SELECT 'removed' AS _set, _GuardianID AS `GuardianID`, mychild AS `PersonID`, myadult AS `UserID`,
        mytargetlevel AS `Level`, myerased AS `PersonErased`, myphoto AS `PhotoKey`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
