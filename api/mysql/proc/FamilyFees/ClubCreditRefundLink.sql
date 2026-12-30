USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCreditRefundLink`;
DELIMITER $$
CREATE PROCEDURE `ClubCreditRefundLink`(
    IN _UserID        INT UNSIGNED,
    IN _RefundID      INT UNSIGNED,
    IN _TransactionID INT UNSIGNED
)
MyProc:BEGIN
    -- THE TREASURER LINKS A PREPARED BANK REFUND TO ITS OUTGOING LINE BY HAND (task 77), when the import could not tell which
    -- (two refunds of the same amount). The treasurer or the president. POST /fees/refunds/:id/link { TransactionID }.
    -- Codes: 118176 no such refund of a club of yours (403) | 117002 | 117003 | 117004 | 118185 that line does not fit | 117010.
    -- Sets: refund.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mylinked INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCreditRefundLink: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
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
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    CALL `CreditRefundLineLink`(_TransactionID, _RefundID, _UserID, mybyname, mylinked);
    IF mylinked = 0 THEN
        ROLLBACK;
        SELECT 118185 AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    CALL `CreditRefundSets`(_RefundID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
