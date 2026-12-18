USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardiansAge18Run`;
DELIMITER $$
CREATE PROCEDURE `GuardiansAge18Run`(
    IN _Today DATE                  -- the job's day (Zagreb)
)
MyProc:BEGIN
    -- THE RULE AT 18, A STEP OF THE DAILY JOB (PLAN §3.2 step 5, §9 question 10 -- the plan's
    -- recommendation; the lawyer confirms; task 10). Idempotent: a second run the same day does nothing.
    --   1 THE NOTICE, 30 DAYS BEFORE: a person who turns 18 within 30 days, still has adults tied
    --     to them and has not said "keep them" -- each adult and the person's own account get the
    --     alert guardian_age18, once (Persons.Age18NoticeAt), and the API mails them ('mails').
    --   2 ON THE DAY (and after it, should a day be missed): the links of a person of full age end
    --     (GuardianEnd, the one place; reason 'age18') UNLESS THE MEMBER KEEPS THEM ON
    --     (Persons.KeepGuardians, PersonKeepGuardiansSet). The record of a member with no account
    --     is then "not claimed": the club invites the member themself.
    -- No caller: the jobs worker.
    -- Sets: alerts, mails [{ UserID, Email, LangID, Name, OnDate, IsSelf }], summary { Noticed, Ended }.
    DECLARE mytoday DATE DEFAULT IFNULL(_Today, CURDATE());
    DECLARE mylastnotif, myguardian, myadult, myperson INT UNSIGNED DEFAULT 0;
    DECLARE mydone INT DEFAULT 0;
    DECLARE mynoticed, myended INT DEFAULT 0;
    DECLARE myerased TINYINT UNSIGNED DEFAULT 0;
    DECLARE myphoto VARCHAR(255) DEFAULT NULL;
    DECLARE myname VARCHAR(255) DEFAULT '';
    DECLARE mycur CURSOR FOR
        SELECT g.`GuardianID`, g.`AdultUserID`, p.`PersonID`, LEFT(TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)), 255)
        FROM `Guardians` g INNER JOIN `Persons` p ON p.`PersonID` = g.`ChildPersonID`
        WHERE g.`EndedAt` IS NULL AND p.`KeepGuardians` = 0 AND p.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, p.`BirthDate`, mytoday) >= 18
        ORDER BY p.`PersonID`, (g.`Level` = 'full'), g.`GuardianID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('GuardiansAge18Run: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    DROP TEMPORARY TABLE IF EXISTS `tmpAge18`;
    CREATE TEMPORARY TABLE `tmpAge18` (`PersonID` INT UNSIGNED NOT NULL PRIMARY KEY, `OnDate` DATE NOT NULL) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpAge18Mails`;
    CREATE TEMPORARY TABLE `tmpAge18Mails` (`UserID` INT UNSIGNED NOT NULL, `PersonID` INT UNSIGNED NOT NULL, `IsSelf` TINYINT UNSIGNED NOT NULL) ENGINE=MEMORY;
    START TRANSACTION;
    INSERT INTO `tmpAge18` (`PersonID`, `OnDate`)
        SELECT p.`PersonID`, DATE_ADD(p.`BirthDate`, INTERVAL 18 YEAR) FROM `Persons` p
        WHERE p.`BirthDate` IS NOT NULL AND p.`Age18NoticeAt` IS NULL AND p.`KeepGuardians` = 0
          AND DATE_ADD(p.`BirthDate`, INTERVAL 18 YEAR) > mytoday AND DATE_ADD(p.`BirthDate`, INTERVAL 18 YEAR) <= mytoday + INTERVAL 30 DAY
          AND EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`EndedAt` IS NULL);
    INSERT INTO `tmpAge18Mails` (`UserID`, `PersonID`, `IsSelf`)
        SELECT g.`AdultUserID`, t.`PersonID`, 0 FROM `tmpAge18` t INNER JOIN `Guardians` g ON g.`ChildPersonID` = t.`PersonID` AND g.`EndedAt` IS NULL;
    INSERT INTO `tmpAge18Mails` (`UserID`, `PersonID`, `IsSelf`)
        SELECT p.`UserID`, p.`PersonID`, 1 FROM `tmpAge18` t INNER JOIN `Persons` p ON p.`PersonID` = t.`PersonID` WHERE p.`UserID` IS NOT NULL;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT x.`UserID`, NULL, 'guardian_age18', x.`PersonID`, LEFT(TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)), 255)
        FROM `tmpAge18Mails` x INNER JOIN `Persons` p ON p.`PersonID` = x.`PersonID`;
    UPDATE `Persons` p INNER JOIN `tmpAge18` t ON t.`PersonID` = p.`PersonID` SET p.`Age18NoticeAt` = NOW();
    SELECT COUNT(*) INTO mynoticed FROM `tmpAge18`;
    SET mydone = 0;
    OPEN mycur;
    endLoop: LOOP
        FETCH mycur INTO myguardian, myadult, myperson, myname;
        IF mydone = 1 THEN
            LEAVE endLoop;
        END IF;
        IF EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`GuardianID` = myguardian AND g.`EndedAt` IS NULL) THEN
            CALL `GuardianEnd`(myguardian, 0, myerased, myphoto);
            SET myended = myended + 1;
        END IF;
        UPDATE `Guardians` SET `EndReason` = 'age18' WHERE `GuardianID` = myguardian AND `EndReason` = '';
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`) VALUES (myadult, NULL, 'guardian_removed', myperson, myname);
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    COMMIT;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` IN ('guardian_age18', 'guardian_removed') AND n.`FromUserID` IS NULL;
    SELECT 'mails' AS _set, u.`UserID`, u.`Email`, u.`LangID`, TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)) AS `Name`, t.`OnDate`, x.`IsSelf`
        FROM `tmpAge18Mails` x INNER JOIN `tmpAge18` t ON t.`PersonID` = x.`PersonID`
        INNER JOIN `Persons` p ON p.`PersonID` = x.`PersonID`
        INNER JOIN `Users` u ON u.`UserID` = x.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    SELECT 'summary' AS _set, mynoticed AS `Noticed`, myended AS `Ended`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAge18`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAge18Mails`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
