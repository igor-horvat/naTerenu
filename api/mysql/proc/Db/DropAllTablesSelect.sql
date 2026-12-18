USE `naTerenu`;
DROP procedure IF EXISTS `DropAllTablesSelect`;
DELIMITER $$
CREATE PROCEDURE `DropAllTablesSelect`()
MyProc:BEGIN
    -- A view (task 12: MemberLedger, MemberFeeState) is dropped as a view.
    SELECT CONCAT('DROP ', IF(table_type = 'VIEW', 'VIEW', 'TABLE'), ' IF EXISTS `', table_schema, '`.`', table_name, '`;')
        FROM information_schema.tables
        WHERE table_schema = DATABASE();
END
