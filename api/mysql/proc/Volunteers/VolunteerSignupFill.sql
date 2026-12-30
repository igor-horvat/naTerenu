USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerSignupFill`;
DELIMITER $$
CREATE PROCEDURE `VolunteerSignupFill`(
    IN _ActionID    INT UNSIGNED,    -- one action's sign-ups, or
    IN _VolunteerID INT UNSIGNED,    -- one volunteer's (the other 0)
    IN _Checks      TINYINT UNSIGNED -- 1 = also the age rule and the child-work answer (the board's view)
)
MyProc:BEGIN
    -- THE SIGN-UPS WITH WHAT THE LAW ASKS OF EACH (PLAN §4.28 steps 3-5; task 83) -> tmpVolSignups: the person, the status, WHY A WRITTEN
    -- CONTRACT IS REQUIRED (Zakon o volonterstvu čl. 26(3), in volunteerRules.ts contractReasons' order: long, children, abroad, risk,
    -- foreign, asked; '' = none), whether the signed scan is in; with _Checks 1 also the age on the action's first day, the age rule's
    -- answer (VolunteerAgeCheck: 0 or its code) and, on an action with children, the child-work answer (VolunteerChildWorkOk: 1 / 0,
    -- yes / no only) and whether there is an account to keep a check on. Internal; selects nothing.
    DECLARE mydone INT DEFAULT 0;
    DECLARE mysignup, myvol, myaction, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykids TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystarts DATE DEFAULT NULL;
    DECLARE mycode, myage INT DEFAULT 0;
    DECLARE myok, myacct TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mycur CURSOR FOR SELECT t.`SignupID`, t.`VolunteerID`, t.`ActionID`, t.`ClubID`, t.`WithChildren`, t.`StartsOn` FROM `tmpVolSignupsKeys` t;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolSignups`;
    CREATE TEMPORARY TABLE `tmpVolSignups` (
        `SignupID`       INT UNSIGNED NOT NULL PRIMARY KEY,
        `ActionID`       INT UNSIGNED NOT NULL,
        `VolunteerID`    INT UNSIGNED NOT NULL,
        `Status`         VARCHAR(10) NOT NULL,
        `Reasons`        VARCHAR(60) NOT NULL DEFAULT '',
        `ContractSigned` VARCHAR(10) NULL,
        `AgeCode`        INT NULL,
        `Age`            INT NULL,
        `ChildWorkOk`    TINYINT UNSIGNED NULL,
        `HasAccount`     TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    INSERT INTO `tmpVolSignups` (`SignupID`, `ActionID`, `VolunteerID`, `Status`, `Reasons`, `ContractSigned`, `HasAccount`)
        SELECT s.`SignupID`, s.`ActionID`, s.`VolunteerID`, s.`Status`,
               CONCAT_WS(',', IF(a.`LongTerm` = 1, 'long', NULL), IF(a.`WithChildren` = 1, 'children', NULL), IF(a.`Abroad` = 1, 'abroad', NULL),
                         IF(a.`HigherRisk` = 1, 'risk', NULL), IF(v.`ForeignCitizen` = 1, 'foreign', NULL), IF(s.`WantsContract` = 1, 'asked', NULL)),
               IF(s.`ContractS3Key` IS NULL, NULL, IFNULL(DATE_FORMAT(s.`ContractSignedOn`, '%Y-%m-%d'), '')),
               IF(IFNULL(v.`UserID`, p.`UserID`) IS NULL, 0, 1)
        FROM `VolunteerSignups` s
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID`
        INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID` AND v.`Kind` = 'member'
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE (IFNULL(_ActionID, 0) > 0 AND s.`ActionID` = _ActionID) OR (IFNULL(_VolunteerID, 0) > 0 AND s.`VolunteerID` = _VolunteerID);
    IF IFNULL(_Checks, 0) = 1 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpVolSignupsKeys`;
        CREATE TEMPORARY TABLE `tmpVolSignupsKeys` ENGINE=MEMORY
            SELECT t.`SignupID`, t.`VolunteerID`, t.`ActionID`, a.`ClubID`, a.`WithChildren`, a.`StartsOn`
            FROM `tmpVolSignups` t INNER JOIN `VolunteerActions` a ON a.`ActionID` = t.`ActionID`
            WHERE t.`Status` IN ('signed', 'accepted');
        OPEN mycur;
        myloop: LOOP
            FETCH mycur INTO mysignup, myvol, myaction, myclub, mykids, mystarts;
            IF mydone = 1 THEN
                LEAVE myloop;
            END IF;
            CALL `VolunteerAgeCheck`(myvol, myaction, mycode, myage);
            SET myok = NULL, myacct = 0;
            IF mykids = 1 THEN
                CALL `VolunteerChildWorkOk`(myclub, myvol, GREATEST(mystarts, mytoday), myok, myacct);
            END IF;
            SET mydone = 0;
            UPDATE `tmpVolSignups` t SET t.`AgeCode` = mycode, t.`Age` = myage, t.`ChildWorkOk` = IF(mykids = 1, IFNULL(myok, 0), NULL)
                WHERE t.`SignupID` = mysignup;
        END LOOP;
        CLOSE mycur;
        DROP TEMPORARY TABLE IF EXISTS `tmpVolSignupsKeys`;
    END IF;
END $$

DELIMITER ;
