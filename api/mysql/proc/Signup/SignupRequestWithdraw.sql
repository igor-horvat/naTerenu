USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SignupRequestWithdraw`;
DELIMITER $$
CREATE PROCEDURE `SignupRequestWithdraw`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED
)
MyProc:BEGIN
    -- THE SENDER TAKES AN OPEN REQUEST BACK (PLAN §3.3 step 4; task 11). Only their own, only
    -- while open. The OIB typed on the form is cleared: the club never took the person in.
    -- Codes: 117572 no such open request of yours.
    -- Sets: request { RequestID, ClubID, Status }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SELECT r.`ClubID` INTO myclub FROM `SignupRequests` r
        WHERE r.`RequestID` = _RequestID AND r.`ByUserID` = _UserID AND r.`Status` = 'open' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117572 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `SignupRequests` SET `Status` = 'withdrawn', `DecidedAt` = NOW(), `OibEnc` = NULL, `OibHash` = NULL
        WHERE `RequestID` = _RequestID AND `Status` = 'open';
    SELECT 'request' AS _set, _RequestID AS `RequestID`, myclub AS `ClubID`, 'withdrawn' AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
