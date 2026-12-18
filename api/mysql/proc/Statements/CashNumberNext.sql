USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CashNumberNext`;
DELIMITER $$
CREATE PROCEDURE `CashNumberNext`(
    IN  _ClubID INT UNSIGNED,
    IN  _Year   SMALLINT UNSIGNED,
    IN  _Kind   VARCHAR(12),         -- confirmation (task 14) | uplatnica | isplatnica (task 22)
    OUT _No     INT UNSIGNED
)
MyProc:BEGIN
    -- THE NEXT NUMBER OF A CASH DOCUMENT, WITH NO GAPS (PLAN §4.14 step 4; task 14: the confirmation
    -- of a cash payment) -- THE one place such a number is given. MUST BE CALLED INSIDE THE CALLER'S
    -- TRANSACTION: the counter's row is written first, so its lock is held until the payment is
    -- committed -- two parallel cash payments wait for each other and get consecutive numbers, and a
    -- payment that rolls back takes its number back with it. The counter only goes up (MemberNumberNext's
    -- pattern). Internal: no transaction of its own, selects nothing.
    SET _No = 0;
    IF IFNULL(_Kind, '') NOT IN ('confirmation', 'uplatnica', 'isplatnica') OR IFNULL(_Year, 0) < 2000 THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `CashCounters` (`ClubID`, `Year`, `Kind`, `LastNo`) VALUES (_ClubID, _Year, _Kind, 1)
        ON DUPLICATE KEY UPDATE `LastNo` = `LastNo` + 1;
    SELECT `LastNo` INTO _No FROM `CashCounters` WHERE `ClubID` = _ClubID AND `Year` = _Year AND `Kind` = _Kind;
END $$

DELIMITER ;
