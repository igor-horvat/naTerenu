USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianRemove`;
DELIMITER $$
CREATE PROCEDURE `GuardianRemove`(
    IN _UserID     INT UNSIGNED,
    IN _GuardianID INT UNSIGNED
)
MyProc:BEGIN
    -- End a link between an adult and a child (PLAN §3.2 step 4):
    --   * anybody removes THEMSELF (a guardian or a helper);
    --   * a GUARDIAN (level full) removes a HELPER of the same child;
    --   * a guardian CANNOT remove another guardian (117304): our admin can (AdminGuardianRemove,
    --     audited), and the secretary on a written request (task 10);
    --   * a helper removes nobody else (117302).
    -- A link that is not of one of the caller's children is "not found" (117305).
    -- Codes: 117305 | 117302 | 117304 | 117310 rolled back.
    -- Sets: removed { GuardianID, PersonID, UserID, Self, PersonErased, PhotoKey }, alerts (0..1:
    --       guardian_removed to the adult somebody else removed).
    DECLARE mychild INT UNSIGNED DEFAULT 0;
    DECLARE myadult INT UNSIGNED DEFAULT 0;
    DECLARE mytargetlevel VARCHAR(10) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myerased TINYINT UNSIGNED DEFAULT 0;
    DECLARE myphoto VARCHAR(255) DEFAULT NULL;
    DECLARE mychildname VARCHAR(101) DEFAULT '';
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('GuardianRemove: ', IFNULL(@myerr, '')), 100));
        SELECT 117310 AS exit_code;
    END;
    SELECT g.`ChildPersonID`, g.`AdultUserID`, g.`Level` INTO mychild, myadult, mytargetlevel
        FROM `Guardians` g WHERE g.`GuardianID` = _GuardianID AND g.`EndedAt` IS NULL LIMIT 1;
    IF IFNULL(mychild, 0) = 0 THEN
        SELECT 117305 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `PersonAccessCheck`(_UserID, mychild, mylevel);
    IF mylevel NOT IN ('full', 'helper') THEN
        SELECT 117305 AS exit_code; LEAVE MyProc;
    END IF;
    IF myadult <> _UserID THEN
        IF mylevel <> 'full' THEN
            SELECT 117302 AS exit_code; LEAVE MyProc;
        END IF;
        IF mytargetlevel = 'full' THEN
            SELECT 117304 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)) INTO mychildname FROM `Persons` p WHERE p.`PersonID` = mychild;
    START TRANSACTION;
    CALL `GuardianEnd`(_GuardianID, _UserID, myerased, myphoto);
    IF myadult <> _UserID THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            VALUES (myadult, _UserID, 'guardian_removed', mychild, LEFT(mychildname, 255));
        SET mynotif = LAST_INSERT_ID();
    END IF;
    COMMIT;
    SELECT 'removed' AS _set, _GuardianID AS `GuardianID`, mychild AS `PersonID`, myadult AS `UserID`,
        IF(myadult = _UserID, 1, 0) AS `Self`, myerased AS `PersonErased`, myphoto AS `PhotoKey`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
