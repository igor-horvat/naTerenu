USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PersonKeepGuardiansSet`;
DELIMITER $$
CREATE PROCEDURE `PersonKeepGuardiansSet`(
    IN _UserID INT UNSIGNED,
    IN _Keep   TINYINT UNSIGNED     -- 1 = my guardians stay after I turn 18; 0 = they do not
)
MyProc:BEGIN
    -- "AT 18 THE GUARDIANS' ACCESS ENDS UNLESS THE MEMBER KEEPS THEM ON" (PLAN §3.2 step 5, §9
    -- question 10 -- the plan's recommendation; the lawyer confirms; task 10): the person with an
    -- OWN ACCOUNT says so, for themself (the UserID is the token's; nobody says it for somebody
    -- else). Keep = 1: the daily step leaves the links. Keep = 0 once of full age: the links end
    -- NOW (GuardianEnd, reason 'age18'), and each adult is told.
    -- Codes: 117301 no person | 117010.
    -- Sets: result { PersonID, KeepGuardians, Ended }, alerts.
    DECLARE myperson, myguardian, myadult, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE mydone INT DEFAULT 0;
    DECLARE myended INT DEFAULT 0;
    DECLARE myerased TINYINT UNSIGNED DEFAULT 0;
    DECLARE myphoto VARCHAR(255) DEFAULT NULL;
    DECLARE mycur CURSOR FOR SELECT g.`GuardianID`, g.`AdultUserID` FROM `Guardians` g WHERE g.`ChildPersonID` = myperson AND g.`EndedAt` IS NULL ORDER BY (g.`Level` = 'full'), g.`GuardianID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('PersonKeepGuardiansSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT p.`PersonID`, p.`BirthDate` INTO myperson, mybirth FROM `Persons` p WHERE p.`UserID` = _UserID LIMIT 1;
    IF IFNULL(myperson, 0) = 0 THEN
        SELECT 117301 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    UPDATE `Persons` SET `KeepGuardians` = IF(IFNULL(_Keep, 0) = 1, 1, 0) WHERE `PersonID` = myperson;
    IF IFNULL(_Keep, 0) = 0 AND mybirth IS NOT NULL AND TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) >= 18 THEN
        SET mydone = 0;
        OPEN mycur;
        endLoop: LOOP
            FETCH mycur INTO myguardian, myadult;
            IF mydone = 1 THEN
                LEAVE endLoop;
            END IF;
            IF EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`GuardianID` = myguardian AND g.`EndedAt` IS NULL) THEN
                CALL `GuardianEnd`(myguardian, _UserID, myerased, myphoto);
                SET myended = myended + 1;
            END IF;
            UPDATE `Guardians` SET `EndReason` = 'age18' WHERE `GuardianID` = myguardian AND `EndReason` = '';
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT myadult, _UserID, 'guardian_removed', myperson, LEFT(TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)), 255) FROM `Persons` p WHERE p.`PersonID` = myperson;
            SET mydone = 0;
        END LOOP;
        CLOSE mycur;
    END IF;
    COMMIT;
    SELECT 'result' AS _set, myperson AS `PersonID`, IF(IFNULL(_Keep, 0) = 1, 1, 0) AS `KeepGuardians`, myended AS `Ended`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'guardian_removed' AND n.`RefID` = myperson AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
