USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ObligationKindsVisibleFill`;
DELIMITER $$
CREATE PROCEDURE `ObligationKindsVisibleFill`(
    IN _IsPresident TINYINT UNSIGNED,
    IN _IsTreasurer TINYINT UNSIGNED,
    IN _IsSecretary TINYINT UNSIGNED
)
MyProc:BEGIN
    -- WHICH KINDS OF OBLIGATION THESE BOARD ROLES SEE (task 25): THE ONE PLACE the codebook's Roles are read (obligationRules.ts
    -- kindVisible is the twin). Into tmpObKinds (Code). A role outside the board sees none. Internal: no result set.
    DROP TEMPORARY TABLE IF EXISTS `tmpObKinds`;
    CREATE TEMPORARY TABLE `tmpObKinds` (`Code` VARCHAR(30) NOT NULL PRIMARY KEY) ENGINE=MEMORY DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT INTO `tmpObKinds` (`Code`)
        SELECT k.`Code` FROM `ObligationKinds` k
        WHERE (IFNULL(_IsPresident, 0) = 1 AND FIND_IN_SET('president', k.`Roles`) > 0)
           OR (IFNULL(_IsTreasurer, 0) = 1 AND FIND_IN_SET('treasurer', k.`Roles`) > 0)
           OR (IFNULL(_IsSecretary, 0) = 1 AND FIND_IN_SET('secretary', k.`Roles`) > 0);
END $$

DELIMITER ;
