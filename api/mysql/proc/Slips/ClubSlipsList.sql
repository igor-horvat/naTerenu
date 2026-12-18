USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSlipsList`;
DELIMITER $$
CREATE PROCEDURE `ClubSlipsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Period CHAR(6),           -- '' = every period
    IN _RunID  INT UNSIGNED       -- 0 = every run (and the charges outside a run)
)
MyProc:BEGIN
    -- "ČLANARINE -> UPLATNICE" (task 13; PLAN §4.4 "the treasurer issues and sends"): THE TREASURER OR
    -- THE PRESIDENT. What went out: each slip with its member, the payer's NAME (a payer contact:
    -- what the treasurer sees anyway -- never an e-mail or an address), how far its mail got, whether
    -- the link was opened, replaced or not; and the summary: the mail states, the charges that are
    -- open and have no slip yet ("Pošaljite neposlane": issued in setup, or a payer who came later),
    -- whether the club may send now (CanSend; SendCode = ClubSendCheck's answer) and has a default
    -- account (HasAccount: "a club with no default IBAN cannot issue slips", srv says so).
    -- Codes: 117001 | 117002.
    -- Sets: summary { ClubID, ClubStatus, CanSend, SendCode, HasAccount, Slips, Queued, Sent, NoEmail, Failed, Dropped, Opened,
    --       Replaced, Unsent }, slips [{ SlipID, ChargeID, MemberID, MemberNo, Name, Surname, PayerName, Via, MailState, MailedAt,
    --       LinkOpenedAt, Replaced, CreatedAt, Period, PlanName, Kind, OpenCents, ChargeStatus, SlipState, RunID }] (the newest 2000).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysend, myaccount INT DEFAULT 0;
    DECLARE myperiod CHAR(6) DEFAULT IFNULL(_Period, '');
    DECLARE myrun INT UNSIGNED DEFAULT IFNULL(_RunID, 0);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, 'parents', mysend);
    CALL `ClubSlipAccountCheck`(_ClubID, myaccount);
    SELECT 'summary' AS _set, _ClubID AS `ClubID`, mystatus AS `ClubStatus`, IF(mysend = 0, 1, 0) AS `CanSend`, mysend AS `SendCode`,
        IF(myaccount = 0, 1, 0) AS `HasAccount`,
        CAST(COUNT(s.`SlipID`) AS UNSIGNED) AS `Slips`,
        CAST(IFNULL(SUM(s.`ReplacedAt` IS NULL AND s.`MailState` IN ('queued', 'sending')), 0) AS UNSIGNED) AS `Queued`,
        CAST(IFNULL(SUM(s.`ReplacedAt` IS NULL AND s.`MailState` = 'sent'), 0) AS UNSIGNED) AS `Sent`,
        CAST(IFNULL(SUM(s.`ReplacedAt` IS NULL AND s.`MailState` = 'noEmail'), 0) AS UNSIGNED) AS `NoEmail`,
        CAST(IFNULL(SUM(s.`ReplacedAt` IS NULL AND s.`MailState` = 'failed'), 0) AS UNSIGNED) AS `Failed`,
        CAST(IFNULL(SUM(s.`ReplacedAt` IS NULL AND s.`MailState` = 'dropped'), 0) AS UNSIGNED) AS `Dropped`,
        CAST(IFNULL(SUM(s.`LinkOpenedAt` IS NOT NULL), 0) AS UNSIGNED) AS `Opened`,
        CAST(IFNULL(SUM(s.`ReplacedAt` IS NOT NULL), 0) AS UNSIGNED) AS `Replaced`,
        CAST((SELECT COUNT(*) FROM `SlipCharges` v WHERE v.`ClubID` = _ClubID
                AND v.`SlipState` IN ('open', 'unavailable', 'noAccount') AND v.`Kind` IN ('fee', 'opening') AND v.`Reference` <> ''
                AND v.`Status` IN ('open', 'partly') AND v.`OpenCents` > 0
                AND (myperiod = '' OR v.`Period` = myperiod) AND (myrun = 0 OR v.`RunID` = myrun)
                AND NOT EXISTS (SELECT 1 FROM `Slips` x WHERE x.`ChargeID` = v.`ChargeID` AND x.`ReplacedAt` IS NULL AND x.`MailState` <> 'failed')) AS UNSIGNED) AS `Unsent`
        FROM `Slips` s INNER JOIN `Charges` ch ON ch.`ChargeID` = s.`ChargeID`
        WHERE s.`ClubID` = _ClubID AND (myperiod = '' OR ch.`Period` = myperiod) AND (myrun = 0 OR ch.`RunID` = myrun);
    SELECT 'slips' AS _set, s.`SlipID`, s.`ChargeID`, s.`MemberID`, v.`MemberNo`, v.`MemberName` AS `Name`, v.`MemberSurname` AS `Surname`,
        IFNULL(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), '') AS `PayerName`, s.`Via`, s.`MailState`, s.`MailedAt`, s.`LinkOpenedAt`,
        IF(s.`ReplacedAt` IS NULL, 0, 1) AS `Replaced`, s.`CreatedAt`, v.`Period`, v.`PlanName`, v.`Kind`, v.`OpenCents`,
        v.`Status` AS `ChargeStatus`, IF(s.`ReplacedAt` IS NOT NULL, 'replaced', v.`SlipState`) AS `SlipState`, v.`RunID`
        FROM `Slips` s
        INNER JOIN `SlipCharges` v ON v.`ChargeID` = s.`ChargeID`
        LEFT JOIN `Users` u ON u.`UserID` = s.`PayerUserID`
        WHERE s.`ClubID` = _ClubID AND (myperiod = '' OR v.`Period` = myperiod) AND (myrun = 0 OR v.`RunID` = myrun)
        ORDER BY s.`SlipID` DESC
        LIMIT 2000;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
