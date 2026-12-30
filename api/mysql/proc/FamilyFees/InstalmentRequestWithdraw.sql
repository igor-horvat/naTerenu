USE `naTerenu`;
DROP PROCEDURE IF EXISTS `InstalmentRequestWithdraw`;
DELIMITER $$
CREATE PROCEDURE `InstalmentRequestWithdraw`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED
)
MyProc:BEGIN
    -- THE ASKER TAKES A REQUEST FOR INSTALMENTS BACK while it is open (task 77). POST /fees/mine/instalment-requests/:id/withdraw.
    -- Codes: 118170 no such request of yours (403) | 118171 not open. Sets: request.
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT r.`Status` INTO mystatus FROM `InstalmentRequests` r WHERE r.`RequestID` = _RequestID AND r.`AskedByUserID` = _UserID AND IFNULL(_UserID, 0) > 0 LIMIT 1;
    IF IFNULL(mystatus, '') = '' THEN
        SELECT 118170 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'open' THEN
        SELECT 118171 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `InstalmentRequests` SET `Status` = 'withdrawn', `DecidedAt` = NOW() WHERE `RequestID` = _RequestID AND `Status` = 'open';
    SELECT 'request' AS _set, r.`RequestID`, r.`ChargeID`, r.`MemberID`, r.`ClubID`, r.`Parts`, r.`Status` FROM `InstalmentRequests` r WHERE r.`RequestID` = _RequestID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
