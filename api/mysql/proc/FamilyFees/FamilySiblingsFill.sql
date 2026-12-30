USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySiblingsFill`;
DELIMITER $$
CREATE PROCEDURE `FamilySiblingsFill`(
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- A MEMBER'S BROTHERS AND SISTERS FOR THE CLUB (task 77; internal): the other members of the same club (left ones too: a
    -- credit may still move) who SHARE A PAYER with the member by task 10's rule (FamilyPayersFill over the pair). Fills
    -- tmpFamilySiblings (MemberID) and tmpSiblingPayers (MemberID, UserID): for each sibling, the common payers -- the people who
    -- may agree to move a credit between the two. Candidates are found through the member's payers' links (an own record,
    -- a guardian link, a named payer), then each is checked by the rule itself.
    DECLARE myclub, mycand INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySiblings`;
    CREATE TEMPORARY TABLE `tmpFamilySiblings` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpSiblingPayers`;
    CREATE TEMPORARY TABLE `tmpSiblingPayers` (`MemberID` INT UNSIGNED NOT NULL, `UserID` INT UNSIGNED NOT NULL, PRIMARY KEY (`MemberID`, `UserID`)) ENGINE=MEMORY;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF myclub = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `MemberPayersFill`(_MemberID);
    DROP TEMPORARY TABLE IF EXISTS `tmpAnchorPayers`;
    CREATE TEMPORARY TABLE `tmpAnchorPayers` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpAnchorPayers` (`UserID`) SELECT t.`UserID` FROM `tmpMemberPayers` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpSiblingCands`;
    CREATE TEMPORARY TABLE `tmpSiblingCands` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpSiblingCands` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL
        INNER JOIN `tmpAnchorPayers` a ON a.`UserID` = g.`AdultUserID`
        WHERE m.`ClubID` = myclub AND m.`MemberID` <> _MemberID;
    INSERT IGNORE INTO `tmpSiblingCands` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `tmpAnchorPayers` a ON a.`UserID` = m.`PayerUserID`
        WHERE m.`ClubID` = myclub AND m.`MemberID` <> _MemberID;
    INSERT IGNORE INTO `tmpSiblingCands` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` INNER JOIN `tmpAnchorPayers` a ON a.`UserID` = p.`UserID`
        WHERE m.`ClubID` = myclub AND m.`MemberID` <> _MemberID;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnchorPayers`;
    SET mycand = IFNULL((SELECT MIN(c.`MemberID`) FROM `tmpSiblingCands` c), 0);
    WHILE mycand > 0 DO
        DROP TEMPORARY TABLE IF EXISTS `tmpFamilyMembers`;
        CREATE TEMPORARY TABLE `tmpFamilyMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
        INSERT INTO `tmpFamilyMembers` (`MemberID`) VALUES (_MemberID), (mycand);
        CALL `FamilyPayersFill`();
        IF EXISTS (SELECT 1 FROM `tmpFamilyPayers`) THEN
            INSERT IGNORE INTO `tmpFamilySiblings` (`MemberID`) VALUES (mycand);
            INSERT IGNORE INTO `tmpSiblingPayers` (`MemberID`, `UserID`) SELECT mycand, f.`UserID` FROM `tmpFamilyPayers` f;
        END IF;
        SET mycand = IFNULL((SELECT MIN(c.`MemberID`) FROM `tmpSiblingCands` c WHERE c.`MemberID` > mycand), 0);
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpSiblingCands`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilyMembers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilyPayers`;
END $$

DELIMITER ;
