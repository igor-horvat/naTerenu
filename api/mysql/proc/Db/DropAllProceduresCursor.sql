USE `naTerenu`;
DROP procedure IF EXISTS `DropAllProceduresCursor`;
DELIMITER $$
CREATE PROCEDURE `DropAllProceduresCursor`()
MyProc:BEGIN
    DECLARE dropcommand VARCHAR(255);
    DECLARE done INT DEFAULT FALSE;

    DECLARE cur CURSOR FOR
        SELECT CONCAT('DROP PROCEDURE IF EXISTS `', routine_schema, '`.`', routine_name, '`;')
            FROM information_schema.routines
            WHERE routine_type = 'PROCEDURE' AND routine_schema = DATABASE();
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;

    OPEN cur;

    read_loop: LOOP
        FETCH cur INTO dropcommand;
        IF done
        THEN
            LEAVE read_loop;
        END IF;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('1-', dropcommand)  );

        -- SET @s = dropcommand;
        -- PREPARE stmt FROM @s;
        -- EXECUTE stmt;
        -- DEALLOCATE PREPARE stmt;

    END LOOP;

    CLOSE cur;
END
