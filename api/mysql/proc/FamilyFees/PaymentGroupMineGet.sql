USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PaymentGroupMineGet`;
DELIMITER $$
CREATE PROCEDURE `PaymentGroupMineGet`(
    IN _UserID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED
)
MyProc:BEGIN
    -- A FAMILY'S PAYMENT, A PAYER'S SIDE (task 77, PLAN §4.22 step 6): the one confirmation names every child of the group, so
    -- only somebody who may see the fees of EVERY member of it reads it (MemberFeesAccessCheck for each: the parents who paid it).
    -- Another guardian of one child sees that child's own payment on the child's card (MemberFeesMineGet), not the others'.
    -- GET /fees/mine/payments/:id/confirmation of a payment of a group. Codes: 118183 (403). Sets: PaymentGroupSets'.
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mycan TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    IF IFNULL(_UserID, 0) = 0 OR NOT EXISTS (SELECT 1 FROM `PaymentGroups` g WHERE g.`GroupID` = _GroupID) THEN
        SELECT 118183 AS exit_code; LEAVE MyProc;
    END IF;
    SET mymember = IFNULL((SELECT MIN(p.`MemberID`) FROM `Payments` p WHERE p.`GroupID` = _GroupID), 0);
    WHILE mymember > 0 DO
        SET mycan = 0;
        CALL `MemberFeesAccessCheck`(_UserID, mymember, mycan, mylevel);
        IF IFNULL(mycan, 0) = 0 THEN
            SELECT 118183 AS exit_code; LEAVE MyProc;
        END IF;
        SET mymember = IFNULL((SELECT MIN(p.`MemberID`) FROM `Payments` p WHERE p.`GroupID` = _GroupID AND p.`MemberID` > mymember), 0);
    END WHILE;
    CALL `PaymentGroupSets`(_GroupID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
