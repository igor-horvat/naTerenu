USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SensitiveSubjectsReset`;
DELIMITER $$
CREATE PROCEDURE `SensitiveSubjectsReset`()
MyProc:BEGIN
    -- An empty tmpSensSubjects (MemberID) and an empty tmpSensPersons (PersonID, task 21): a proc that reads or writes
    -- sensitive data puts the members (medical: a member record) or the persons (background: a coach's, a volunteer's
    -- criminal-record data -- the account's person) whose data it returns or changes in them, then calls
    -- SensitiveAccessLogAdd (task 20). Internal: no result set.
    DROP TEMPORARY TABLE IF EXISTS `tmpSensSubjects`;
    CREATE TEMPORARY TABLE `tmpSensSubjects` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpSensPersons`;
    CREATE TEMPORARY TABLE `tmpSensPersons` (`PersonID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
END $$

DELIMITER ;
