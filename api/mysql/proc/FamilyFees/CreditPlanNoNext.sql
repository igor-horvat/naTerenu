USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CreditPlanNoNext`;
DELIMITER $$
CREATE PROCEDURE `CreditPlanNoNext`(
    IN  _MemberID INT UNSIGNED,
    IN  _Period   CHAR(6),
    OUT _PlanNo   SMALLINT UNSIGNED   -- 0 = none left
)
MyProc:BEGIN
    -- THE PLAN NUMBER OF A CREDIT'S OWN LINE (task 77; internal): a refund, a transfer out or in is a charge row of its own
    -- (Kind refund | transfer_out | transfer_in) with NO REFERENCE; its PlanNo is the next of 10001 .. 65535 that member and
    -- month never had, so UK_Charges_Live holds and it never meets a plan's (1-8999), a court's / lesson's (9000-9999) or a
    -- family slip's number. Called under the caller's lock on the member's row.
    DECLARE mymax INT UNSIGNED DEFAULT 10000;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _PlanNo = 0;
    SELECT IFNULL(MAX(ch.`PlanNo`), 10000) INTO mymax FROM `Charges` ch
        WHERE ch.`MemberID` = _MemberID AND ch.`Period` = _Period AND ch.`PlanNo` > 10000;
    IF mymax < 65535 THEN
        SET _PlanNo = mymax + 1;
    END IF;
END $$

DELIMITER ;
