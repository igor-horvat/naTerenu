USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCardsMine`;
DELIMITER $$
CREATE PROCEDURE `MemberCardsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- MY CARDS AND MY CHILDREN'S (PLAN §4.23 step 1; task 78): Moje -> Clanska iskaznica. The members I HOLD a card for are
    -- MembersMine's, by the same rule (MemberAccessCheck applied to a list): my own record, or a child I have an active
    -- guardian link to -- full (mama, tata, skrbnik) or helper (pratnja: the grandmother brings the child to training and
    -- shows the card) -- in a club that is active or paused, and not left. 'own' wins over a link.
    --   own, full   the name, the club, the member number, the category, the groups, the season; CanPrint 1
    --   helper      the same WITHOUT the number and the category (as MembersMine); CanPrint 0 (a printed card is a guardian's)
    -- cards: the ACTIVE cards of those members WITH SecretEnc (the API decrypts the key into this answer only: the phone
    -- needs it to make the code offline). A member with no active app card is in `missing`: the API makes one
    -- (MemberCardIssue 'app') and reads again. Nothing medical, nothing about money, no contact, no OIB, no birth date.
    -- Sets: members, cards, missing.
    DROP TEMPORARY TABLE IF EXISTS `tmpCardMine`;
    CREATE TEMPORARY TABLE `tmpCardMine` (
        `MemberID`  int(11) UNSIGNED NOT NULL,
        `Level`     varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        PRIMARY KEY (`MemberID`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF IFNULL(_UserID, 0) > 0 THEN
        INSERT IGNORE INTO `tmpCardMine` (`MemberID`, `Level`)
            SELECT m.`MemberID`, x.`Level`
            FROM `ClubMembers` m
            INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
            INNER JOIN (
                SELECT p.`PersonID`, 'own' AS `Level`, 0 AS `Ord` FROM `Persons` p WHERE p.`UserID` = _UserID
                UNION ALL
                SELECT g.`ChildPersonID`, g.`Level`, 1 FROM `Guardians` g
                    WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
                      AND NOT EXISTS (SELECT 1 FROM `Persons` o WHERE o.`PersonID` = g.`ChildPersonID` AND o.`UserID` = _UserID)
            ) x ON x.`PersonID` = m.`PersonID`
            WHERE m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE()
            ORDER BY x.`Ord`;
    END IF;
    SELECT 'members' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, m.`PersonID`,
        m.`Name`, m.`Surname`, t.`Level`,
        IF(t.`Level` = 'helper', NULL, m.`MemberNo`) AS `MemberNo`,
        IF(t.`Level` = 'helper', NULL, m.`Category`) AS `Category`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                WHERE mg.`MemberID` = m.`MemberID` AND mg.`FromDate` <= CURDATE() AND (mg.`ToDate` IS NULL OR mg.`ToDate` > CURDATE())), '') AS `Groups`,
        IFNULL((SELECT s.`Name` FROM `Seasons` s WHERE s.`ClubID` = m.`ClubID` AND s.`IsCurrent` = 1 LIMIT 1), '') AS `Season`,
        IF(t.`Level` IN ('own', 'full'), 1, 0) AS `CanPrint`
        FROM `tmpCardMine` t
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
        ORDER BY (t.`Level` = 'own') DESC, m.`Name`, m.`Surname`, c.`ShortName`;
    SELECT 'cards' AS _set, k.`CardID`, k.`MemberID`, k.`ClubID`, k.`Kind`, k.`Ref`, k.`SecretEnc`, k.`PrintNo`,
        DATE_FORMAT(k.`IssuedAt`, '%Y-%m-%d %H:%i') AS `IssuedAt`
        FROM `tmpCardMine` t
        INNER JOIN `MemberCards` k ON k.`MemberID` = t.`MemberID` AND k.`Status` = 'active'
        ORDER BY k.`MemberID`, k.`Kind`;
    SELECT 'missing' AS _set, t.`MemberID`
        FROM `tmpCardMine` t
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` = 'active'
        WHERE NOT EXISTS (SELECT 1 FROM `MemberCards` k WHERE k.`MemberID` = t.`MemberID` AND k.`Kind` = 'app' AND k.`Status` = 'active');
    DROP TEMPORARY TABLE IF EXISTS `tmpCardMine`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
