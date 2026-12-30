USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPaymentGroupGet`;
DELIMITER $$
CREATE PROCEDURE `ClubPaymentGroupGet`(
    IN _UserID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE PAYMENT FOR SEVERAL MEMBERS, THE CLUB'S SIDE (task 77): the treasurer and the president. GET /payments/:id/confirmation
    -- of a payment of a group draws this (one confirmation for the family). Codes: 118183 no such group of a club of yours (403) | 117002.
    -- Sets: PaymentGroupSets'.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SET myclub = IFNULL((SELECT g.`ClubID` FROM `PaymentGroups` g WHERE g.`GroupID` = _GroupID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 118183 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 118183 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `PaymentGroupSets`(_GroupID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
