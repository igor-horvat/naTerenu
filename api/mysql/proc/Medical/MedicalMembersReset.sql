USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalMembersReset`;
DELIMITER $$
CREATE PROCEDURE `MedicalMembersReset`()
MyProc:BEGIN
    -- An empty tmpMedMembers (MemberID): the members MedicalStatusFill works the status out for (task 20). Internal.
    DROP TEMPORARY TABLE IF EXISTS `tmpMedMembers`;
    CREATE TEMPORARY TABLE `tmpMedMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
END $$

DELIMITER ;
