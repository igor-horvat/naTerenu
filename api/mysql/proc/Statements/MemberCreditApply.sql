USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCreditApply`;
DELIMITER $$
CREATE PROCEDURE `MemberCreditApply`(
    IN  _MemberID INT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,      -- NULL = nobody (the daily job's auto-issue)
    IN  _ByName   VARCHAR(101),
    OUT _Applied  INT UNSIGNED       -- cents put on charges now
)
MyProc:BEGIN
    -- task 77: the loop is MemberCreditSpend's (the one INSERT of a credit's allocation); 0 = the oldest open charges.
    CALL `MemberCreditSpend`(_MemberID, 0, _ByUserID, _ByName, _Applied);
END $$

DELIMITER ;
