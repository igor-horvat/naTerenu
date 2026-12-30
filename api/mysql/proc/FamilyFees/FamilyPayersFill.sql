USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilyPayersFill`;
DELIMITER $$
CREATE PROCEDURE `FamilyPayersFill`()
MyProc:BEGIN
    -- WHO PAYS FOR ALL OF THEM (task 77; internal): reads tmpFamilyMembers (MemberID), fills tmpFamilyPayers (UserID) with the
    -- users who are a payer of EVERY one of those members by task 10's rule (MemberPayersFill: the member of full age with an
    -- account | the payer a guardian named | every full guardian). Brothers and sisters for the club are members who share such a
    -- payer: a credit moves between them only when one of these agrees (ClubCreditTransfer), a family's cash confirmation is mailed
    -- to these only (ClubCashFamilyPaymentAdd) -- never to a half-brother's other parent.
    DECLARE mymember, myn INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilyPayerHits`;
    CREATE TEMPORARY TABLE `tmpFamilyPayerHits` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `Hits` INT UNSIGNED NOT NULL) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilyPayers`;
    CREATE TEMPORARY TABLE `tmpFamilyPayers` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    SET myn = IFNULL((SELECT COUNT(*) FROM `tmpFamilyMembers`), 0);
    SET mymember = IFNULL((SELECT MIN(f.`MemberID`) FROM `tmpFamilyMembers` f), 0);
    WHILE mymember > 0 DO
        CALL `MemberPayersFill`(mymember);
        INSERT INTO `tmpFamilyPayerHits` (`UserID`, `Hits`) SELECT t.`UserID`, 1 FROM `tmpMemberPayers` t
            ON DUPLICATE KEY UPDATE `Hits` = `Hits` + 1;
        SET mymember = IFNULL((SELECT MIN(f.`MemberID`) FROM `tmpFamilyMembers` f WHERE f.`MemberID` > mymember), 0);
    END WHILE;
    IF myn > 0 THEN
        INSERT INTO `tmpFamilyPayers` (`UserID`) SELECT h.`UserID` FROM `tmpFamilyPayerHits` h WHERE h.`Hits` = myn;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilyPayerHits`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMemberPayers`;
END $$

DELIMITER ;
