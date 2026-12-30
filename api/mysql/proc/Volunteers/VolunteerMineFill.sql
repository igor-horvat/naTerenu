USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerMineFill`;
DELIMITER $$
CREATE PROCEDURE `VolunteerMineFill`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- WHO I MAY SIGN UP TO VOLUNTEER, CLUB BY CLUB (PLAN §4.28 step 2; task 83) -> tmpVolMine:
    --   my own member record (Level own), a child I am a FULL guardian of (Level full; a helper -- pratnja -- never), and myself as an
    --   account the club knows without a member record there (MemberID 0, Level own: a parent who helps, a coach) -- in a club that is
    --   active or paused, not left. Outside the club's plan it is read-only: seen here, refused by VolunteerSignUp (task 84).
    -- With the volunteer's row when there is one, the birth date (the member record's first), the age today and, for a minor, the
    -- consent of the legal representative (MemberConsentCheck 'volunteering', or the board's note of a signed paper).
    -- Internal; selects nothing.
    DECLARE mydone INT DEFAULT 0;
    DECLARE myrow, mymember INT UNSIGNED DEFAULT 0;
    DECLARE myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mycur CURSOR FOR SELECT t.`RowID`, t.`MemberID` FROM `tmpVolMine` t WHERE t.`MemberID` > 0 AND (t.`Age` IS NULL OR t.`Age` < 18);
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolMine`;
    CREATE TEMPORARY TABLE `tmpVolMine` (
        `RowID`       INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        `ClubID`      INT UNSIGNED NOT NULL,
        `MemberID`    INT UNSIGNED NOT NULL DEFAULT 0,
        `Level`       VARCHAR(10) NOT NULL,
        `VolunteerID` INT UNSIGNED NOT NULL DEFAULT 0,
        `Name`        VARCHAR(50) NOT NULL DEFAULT '',
        `Surname`     VARCHAR(50) NOT NULL DEFAULT '',
        `BirthDate`   DATE NULL,
        `Age`         INT NULL,
        `Consent`     TINYINT UNSIGNED NOT NULL DEFAULT 0,
        UNIQUE KEY `UK_tmpVolMine` (`ClubID`, `MemberID`)
    ) ENGINE=MEMORY;
    IF IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `tmpVolMine` (`ClubID`, `MemberID`, `Level`, `Name`, `Surname`, `BirthDate`)
        SELECT m.`ClubID`, m.`MemberID`, x.`Level`, m.`Name`, m.`Surname`, m.`BirthDate`
        FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN (
            SELECT p.`PersonID`, 'own' AS `Level`, 0 AS `Ord` FROM `Persons` p WHERE p.`UserID` = _UserID
            UNION ALL
            SELECT g.`ChildPersonID`, 'full', 1 FROM `Guardians` g
                WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
                  AND NOT EXISTS (SELECT 1 FROM `Persons` o WHERE o.`PersonID` = g.`ChildPersonID` AND o.`UserID` = _UserID)
        ) x ON x.`PersonID` = m.`PersonID`
        WHERE m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday
        ORDER BY x.`Ord`;
    -- myself as an account the club knows (a role, a guardian or a helper there) with no member record of my own in that club
    INSERT IGNORE INTO `tmpVolMine` (`ClubID`, `MemberID`, `Level`, `Name`, `Surname`, `BirthDate`)
        SELECT y.`ClubID`, 0, 'own', LEFT(u.`Name`, 50), LEFT(u.`Surname`, 50), (SELECT p.`BirthDate` FROM `Persons` p WHERE p.`UserID` = _UserID LIMIT 1)
        FROM (SELECT r.`ClubID` FROM `ClubRoles` r WHERE r.`UserID` = _UserID AND r.`Active` = 1
              UNION
              SELECT m.`ClubID` FROM `Guardians` g INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID` AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
                  WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL) y
        INNER JOIN `Clubs` c ON c.`ClubID` = y.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN `Users` u ON u.`UserID` = _UserID AND u.`DeletedAt` IS NULL
        WHERE NOT EXISTS (SELECT 1 FROM `ClubMembers` m2 INNER JOIN `Persons` p2 ON p2.`PersonID` = m2.`PersonID` AND p2.`UserID` = _UserID
                          WHERE m2.`ClubID` = y.`ClubID` AND (m2.`LeftDate` IS NULL OR m2.`LeftDate` > mytoday));
    -- the volunteer's row, the birth date it holds when the record has none, the age
    UPDATE `tmpVolMine` t INNER JOIN `Volunteers` v ON v.`ClubID` = t.`ClubID` AND v.`MemberID` = t.`MemberID` AND t.`MemberID` > 0
        SET t.`VolunteerID` = v.`VolunteerID`, t.`BirthDate` = IFNULL(t.`BirthDate`, v.`BirthDate`);
    UPDATE `tmpVolMine` t INNER JOIN `Volunteers` v ON v.`ClubID` = t.`ClubID` AND v.`UserID` = _UserID AND v.`Kind` = 'adult' AND t.`MemberID` = 0
        SET t.`VolunteerID` = v.`VolunteerID`, t.`BirthDate` = IFNULL(t.`BirthDate`, v.`BirthDate`);
    UPDATE `tmpVolMine` t SET t.`Age` = IF(t.`BirthDate` IS NULL, NULL, TIMESTAMPDIFF(YEAR, t.`BirthDate`, mytoday));
    -- a minor's consent (the one reader: MemberConsentCheck), or the paper the board noted
    OPEN mycur;
    mloop: LOOP
        SET mydone = 0;
        FETCH mycur INTO myrow, mymember;
        IF mydone = 1 THEN
            LEAVE mloop;
        END IF;
        CALL `MemberConsentCheck`(mymember, 'volunteering', myhas);
        UPDATE `tmpVolMine` t SET t.`Consent` = IF(myhas = 1 OR EXISTS (SELECT 1 FROM `Volunteers` v WHERE v.`VolunteerID` = t.`VolunteerID` AND v.`PaperConsentOn` IS NOT NULL), 1, 0)
            WHERE t.`RowID` = myrow;
    END LOOP;
    CLOSE mycur;
END $$

DELIMITER ;
