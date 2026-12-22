USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingMyMembersFill`;
DELIMITER $$
CREATE PROCEDURE `BookingMyMembersFill`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED             -- 0 = every club
)
MyProc:BEGIN
    -- INTERNAL (task 70, PLAN §4.18 step 5): THE MEMBER RECORDS THIS USER ACTS FOR, into tmpBookMine (MemberID, ClubID, Level,
    -- Name, Surname, BirthDate): 'own' (the caller's own record), 'full' (a guardian's child), 'helper' (pratnja: may read a
    -- booking, never make or cancel one). The same levels as MemberAccessCheck (PersonAccessCheck), read for many records at
    -- once; members who left are not in it. Selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpBookMine`;
    CREATE TEMPORARY TABLE `tmpBookMine` (
        `MemberID`  int(11) UNSIGNED NOT NULL,
        `ClubID`    int(11) UNSIGNED NOT NULL,
        `Level`     varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Name`      varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Surname`   varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `BirthDate` date NULL DEFAULT NULL,
        PRIMARY KEY (`MemberID`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `tmpBookMine` (`MemberID`, `ClubID`, `Level`, `Name`, `Surname`, `BirthDate`)
        SELECT m.`MemberID`, m.`ClubID`, 'own', m.`Name`, m.`Surname`, m.`BirthDate`
        FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE p.`UserID` = _UserID AND (IFNULL(_ClubID, 0) = 0 OR m.`ClubID` = _ClubID)
          AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    INSERT IGNORE INTO `tmpBookMine` (`MemberID`, `ClubID`, `Level`, `Name`, `Surname`, `BirthDate`)
        SELECT m.`MemberID`, m.`ClubID`, g.`Level`, m.`Name`, m.`Surname`, m.`BirthDate`
        FROM `Guardians` g INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID`
        WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND (IFNULL(_ClubID, 0) = 0 OR m.`ClubID` = _ClubID)
          AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
END $$

DELIMITER ;
