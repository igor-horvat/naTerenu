USE `naTerenu`;
DROP procedure IF EXISTS `DropAllProceduresSelect`;
DELIMITER $$
CREATE PROCEDURE `DropAllProceduresSelect`()
MyProc:BEGIN
    SELECT CONCAT('DROP PROCEDURE IF EXISTS `', routine_schema, '`.`', routine_name, '`;')
        FROM information_schema.routines
        WHERE routine_type = 'PROCEDURE' AND routine_schema = DATABASE();
END
