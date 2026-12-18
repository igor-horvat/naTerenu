USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPeopleFill`;
DELIMITER $$
CREATE PROCEDURE `ClubPeopleFill`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE ACCOUNTS A CLUB KNOWS (task 21: who the president may add to the people who need a posebno uvjerenje -- "a
    -- volunteer, a driver", PLAN §4.13 step 1 -- and whose record a background proc may open): into tmpClubPeople (UserID,
    -- Roles, Guardian, Helper, Member) every account that is not erased and holds an ACTIVE club role there, or is a guardian
    -- (full) or a helper of a member who has not left, or is a member of full age (by the record) with an own account.
    -- Names only leave the callers, never a contact. Internal: no result set.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
    CREATE TEMPORARY TABLE `tmpClubPeople` (
        `UserID`   INT UNSIGNED NOT NULL PRIMARY KEY,
        `Roles`    VARCHAR(80) NOT NULL DEFAULT '',
        `Guardian` TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Helper`   TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Member`   TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpClubPeople` (`UserID`)
        SELECT r.`UserID` FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Active` = 1;
    INSERT IGNORE INTO `tmpClubPeople` (`UserID`)
        SELECT g.`AdultUserID` FROM `Guardians` g
        INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID` AND m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
        WHERE g.`EndedAt` IS NULL;
    INSERT IGNORE INTO `tmpClubPeople` (`UserID`)
        SELECT p.`UserID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday) AND p.`UserID` IS NOT NULL
          AND m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= mytoday - INTERVAL 18 YEAR;
    DELETE t FROM `tmpClubPeople` t LEFT JOIN `Users` u ON u.`UserID` = t.`UserID` AND u.`DeletedAt` IS NULL WHERE u.`UserID` IS NULL;
    UPDATE `tmpClubPeople` t SET
        t.`Roles` = IFNULL((SELECT GROUP_CONCAT(DISTINCT r.`Role` ORDER BY r.`Role` SEPARATOR ',') FROM `ClubRoles` r
                            WHERE r.`ClubID` = _ClubID AND r.`UserID` = t.`UserID` AND r.`Active` = 1), ''),
        t.`Guardian` = IF(EXISTS (SELECT 1 FROM `Guardians` g INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID` AND m.`ClubID` = _ClubID
                                  AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
                                  WHERE g.`AdultUserID` = t.`UserID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'), 1, 0),
        t.`Helper` = IF(EXISTS (SELECT 1 FROM `Guardians` g INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID` AND m.`ClubID` = _ClubID
                                AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
                                WHERE g.`AdultUserID` = t.`UserID` AND g.`EndedAt` IS NULL AND g.`Level` = 'helper'), 1, 0),
        t.`Member` = IF(EXISTS (SELECT 1 FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                                WHERE m.`ClubID` = _ClubID AND p.`UserID` = t.`UserID` AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)), 1, 0);
END $$

DELIMITER ;
