USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionStaffCheck`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionStaffCheck`(
    IN  _AdminUserID INT UNSIGNED,
    OUT _Code        INT
)
MyProc:BEGIN
    -- OUR ADMIN ONLY (task 84): who may see and change what clubs pay us. 0 | 115203. Internal; selects nothing.
    SET _Code = IF(EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = _AdminUserID AND u.`Role` = 0 AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL), 0, 115203);
END $$

DELIMITER ;
