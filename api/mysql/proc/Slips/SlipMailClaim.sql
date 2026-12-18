USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SlipMailClaim`;
DELIMITER $$
CREATE PROCEDURE `SlipMailClaim`(
    IN _Limit INT UNSIGNED     -- at most this many MAILS (a mail = one payer and one member)
)
MyProc:BEGIN
    -- THE WORKER'S NEXT SLIP MAILS (SlipMailWorker, the minute job slip-mails; task 13): ONE MAIL PER
    -- PAYER AND CHILD (PLAN §4.4 step 4), so the queued slips are taken by (payer, member) -- every
    -- queued slip of that pair at once (a run with a training fee and the season's membership is one
    -- mail with two slips). Only clubs that may send to parents NOW (active) with a default account;
    -- a slip that waits in a paused club stays queued. Before taking: a claim older than 10 minutes
    -- goes back to the queue (the API stopped half-way), and a queued slip that is no longer worth
    -- a mail -- replaced, its payer erased, its charge paid / cancelled / written off -- is dropped.
    -- No caller: the worker. Sets: items [{ SlipID, ClubID, MemberID, PayerUserID, Via, PayerIsHelper,
    -- Email, LangID, PayerName, PayerSurname, PayerStreet, PayerCity, ChargeID, Kind, PlanName, Period,
    -- OpenCents, DueDate, Model, Reference, MemberNo, MemberName, MemberSurname, ClubName,
    -- RecipientName, RecipientStreet, RecipientCity, Iban }], ordered by payer, member, due date.
    DECLARE mylimit INT UNSIGNED DEFAULT LEAST(GREATEST(IFNULL(_Limit, 20), 1), 200);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpSlipClaimPairs`;
        DROP TEMPORARY TABLE IF EXISTS `tmpSlipClaim`;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('SlipMailClaim: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    DROP TEMPORARY TABLE IF EXISTS `tmpSlipClaimPairs`;
    CREATE TEMPORARY TABLE `tmpSlipClaimPairs` (`PayerUserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL,
        PRIMARY KEY (`PayerUserID`, `MemberID`)) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpSlipClaim`;
    CREATE TEMPORARY TABLE `tmpSlipClaim` (`SlipID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    START TRANSACTION;
    UPDATE `Slips` SET `MailState` = 'queued', `ClaimedAt` = NULL
        WHERE `MailState` = 'sending' AND `ClaimedAt` < NOW() - INTERVAL 10 MINUTE;
    UPDATE `Slips` s INNER JOIN `SlipCharges` v ON v.`ChargeID` = s.`ChargeID`
        SET s.`MailState` = 'dropped'
        WHERE s.`MailState` = 'queued'
          AND (s.`ReplacedAt` IS NOT NULL OR s.`PayerUserID` IS NULL OR v.`SlipState` NOT IN ('open', 'unavailable', 'noAccount'));
    INSERT INTO `tmpSlipClaimPairs` (`PayerUserID`, `MemberID`)
        SELECT s.`PayerUserID`, s.`MemberID`
        FROM `Slips` s
        INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` AND c.`Status` = 'active'
        INNER JOIN `ClubBankAccounts` b ON b.`ClubID` = s.`ClubID` AND b.`IsDefault` = 1 AND b.`Active` = 1
        WHERE s.`MailState` = 'queued' AND s.`PayerUserID` IS NOT NULL
        GROUP BY s.`PayerUserID`, s.`MemberID`
        ORDER BY MIN(s.`SlipID`)
        LIMIT mylimit;
    INSERT INTO `tmpSlipClaim` (`SlipID`)
        SELECT s.`SlipID` FROM `Slips` s
        INNER JOIN `tmpSlipClaimPairs` t ON t.`PayerUserID` = s.`PayerUserID` AND t.`MemberID` = s.`MemberID`
        WHERE s.`MailState` = 'queued';
    UPDATE `Slips` s INNER JOIN `tmpSlipClaim` t ON t.`SlipID` = s.`SlipID`
        SET s.`MailState` = 'sending', s.`ClaimedAt` = NOW();
    COMMIT;
    SELECT 'items' AS _set, s.`SlipID`, s.`ClubID`, s.`MemberID`, s.`PayerUserID`, s.`Via`,
        IF(g.`GuardianID` IS NULL, 0, 1) AS `PayerIsHelper`,
        u.`Email`, u.`LangID`, u.`Name` AS `PayerName`, u.`Surname` AS `PayerSurname`,
        IF(g.`GuardianID` IS NULL, v.`MemberAddress`, '') AS `PayerStreet`,
        IF(g.`GuardianID` IS NULL, TRIM(CONCAT(v.`MemberPostalCode`, ' ', v.`MemberCity`)), '') AS `PayerCity`,
        v.`ChargeID`, v.`Kind`, v.`PlanName`, v.`Period`, v.`OpenCents`, v.`DueDate`, v.`Model`, v.`Reference`,
        v.`MemberNo`, v.`MemberName`, v.`MemberSurname`, v.`ClubName`, v.`RecipientName`, v.`RecipientStreet`, v.`RecipientCity`, v.`Iban`
        FROM `tmpSlipClaim` t
        INNER JOIN `Slips` s ON s.`SlipID` = t.`SlipID`
        INNER JOIN `Users` u ON u.`UserID` = s.`PayerUserID`
        INNER JOIN `SlipCharges` v ON v.`ChargeID` = s.`ChargeID`
        LEFT JOIN `Guardians` g ON g.`ChildPersonID` = v.`PersonID` AND g.`AdultUserID` = s.`PayerUserID` AND g.`EndedAt` IS NULL AND g.`Level` = 'helper'
        ORDER BY s.`PayerUserID`, s.`MemberID`, v.`DueDate`, s.`SlipID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpSlipClaimPairs`;
    DROP TEMPORARY TABLE IF EXISTS `tmpSlipClaim`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
