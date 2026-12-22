USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingOptionsMine`;
DELIMITER $$
CREATE PROCEDURE `BookingOptionsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- WHERE AND FOR WHOM I MAY BOOK (PLAN §4.18 step 5; task 70): Rezerviraj teren's first answer. The clubs with the feature
    -- 'booking' on where I am staff or act for a current member (own or full; a helper is not offered), active or paused
    -- (paused: the app says why it cannot book); for each, the members I may book for. Selects nothing about other people.
    -- Sets: clubs { ClubID, ClubName, Status, Staff, MembersSeeList }, members { ClubID, MemberID, Name, Surname, Level }.
    CALL `BookingMyMembersFill`(_UserID, 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpBookClubs`;
    CREATE TEMPORARY TABLE `tmpBookClubs` (
        `ClubID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Staff`  tinyint UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpBookClubs` (`ClubID`, `Staff`)
        SELECT DISTINCT r.`ClubID`, 1 FROM `ClubRoles` r
        WHERE r.`UserID` = _UserID AND r.`Active` = 1 AND r.`Role` IN ('president', 'treasurer', 'secretary', 'coach');
    INSERT IGNORE INTO `tmpBookClubs` (`ClubID`, `Staff`)
        SELECT DISTINCT tm.`ClubID`, 0 FROM `tmpBookMine` tm WHERE tm.`Level` IN ('own', 'full');
    -- the feature: ClubFeaturesFill over these clubs at once
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    CREATE TEMPORARY TABLE `tmpFeatureClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpFeatureClubs` (`ClubID`) SELECT bc.`ClubID` FROM `tmpBookClubs` bc;
    CALL `ClubFeaturesFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    DELETE bc FROM `tmpBookClubs` bc
        LEFT JOIN `tmpClubFeatures` f ON f.`ClubID` = bc.`ClubID` AND f.`Feature` = 'booking' AND f.`IsOn` = 1
        WHERE f.`ClubID` IS NULL;
    SELECT 'clubs' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status`, bc.`Staff`, c.`MembersSeeList`
        FROM `tmpBookClubs` bc INNER JOIN `Clubs` c ON c.`ClubID` = bc.`ClubID`
        WHERE c.`Status` IN ('active', 'paused') OR (bc.`Staff` = 1 AND c.`Status` = 'setup')
        ORDER BY c.`ShortName`;
    SELECT 'members' AS _set, tm.`ClubID`, tm.`MemberID`, tm.`Name`, tm.`Surname`, tm.`Level`
        FROM `tmpBookMine` tm
        WHERE tm.`Level` IN ('own', 'full') AND tm.`ClubID` IN (SELECT bc.`ClubID` FROM `tmpBookClubs` bc)
        ORDER BY tm.`ClubID`, tm.`Level` = 'own' DESC, tm.`Name`, tm.`Surname`;
    DROP TEMPORARY TABLE IF EXISTS `tmpBookClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
