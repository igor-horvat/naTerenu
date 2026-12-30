USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCreditRefundGet`;
DELIMITER $$
CREATE PROCEDURE `ClubCreditRefundGet`(
    IN _UserID   INT UNSIGNED,
    IN _RefundID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE CREDIT PAID BACK (task 77): the treasurer and the president -- the data to copy (and the barcode) for a prepared bank
    -- refund. GET /fees/refunds/:id. Codes: 118176 no such refund of a club of yours (403) | 117002. Sets: CreditRefundSets'.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SET myclub = IFNULL((SELECT r.`ClubID` FROM `CreditRefunds` r WHERE r.`RefundID` = _RefundID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 118176 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 118176 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `CreditRefundSets`(_RefundID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
