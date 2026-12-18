USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DunningMessageClaim`;
DELIMITER $$
CREATE PROCEDURE `DunningMessageClaim`(
    IN _Limit INT UNSIGNED     -- at most this many MESSAGES (a message = one payer, one member, one day)
)
MyProc:BEGIN
    -- THE WORKER'S NEXT REMINDERS (DunningMessageWorker, the minute job dunning-messages; task 15; SlipMailClaim's
    -- pattern): ONE MESSAGE PER PAYER AND CHILD AND DAY -- every queued row of that (payer, member, run day) at
    -- once, so a member with a training fee and the membership at a step gets one alert and one mail.
    -- Before taking, A REMINDER IS NEVER SENT FOR WHAT CHANGED SINCE THE RUN: a queued row is DROPPED (with its
    -- reason) when its charge was paid / cancelled / written off, the member's reminders were paused, the club
    -- may no longer send to parents, or the payer's account was erased. A claim older than 10 minutes goes back
    -- to the queue (the API stopped half-way).
    -- No caller: the worker. Sets: items [{ SentID, ClubID, MemberID, PayerUserID, RunDay, StepKey, Round, Push,
    -- Email, WithSlip, WithCard, DaysFromDue, TextHr, TextEn (the club's text of the step; NULL = ours), Address
    -- (the payer's e-mail), LangID, PayerName, PayerSurname, PayerIsHelper, PayerStreet, PayerCity, ChargeID, Kind,
    -- PlanName, Period, OpenCents (NOW), DueDate, Model, Reference, MemberNo, MemberName, MemberSurname, ClubName,
    -- RecipientName, RecipientStreet, RecipientCity, Iban, SlipState }], ordered by payer, member, day, due date.
    DECLARE mylimit INT UNSIGNED DEFAULT LEAST(GREATEST(IFNULL(_Limit, 20), 1), 200);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpDunningClaimPairs`;
        DROP TEMPORARY TABLE IF EXISTS `tmpDunningClaim`;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('DunningMessageClaim: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningClaimPairs`;
    CREATE TEMPORARY TABLE `tmpDunningClaimPairs` (`PayerUserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, `RunDay` DATE NOT NULL,
        PRIMARY KEY (`PayerUserID`, `MemberID`, `RunDay`)) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningClaim`;
    CREATE TEMPORARY TABLE `tmpDunningClaim` (`SentID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    START TRANSACTION;
    UPDATE `DunningSent` SET `State` = 'queued', `ClaimedAt` = NULL
        WHERE `State` = 'sending' AND `ClaimedAt` < NOW() - INTERVAL 10 MINUTE;
    UPDATE `DunningSent` s
        INNER JOIN `Charges` c ON c.`ChargeID` = s.`ChargeID`
        INNER JOIN `Clubs` k ON k.`ClubID` = s.`ClubID`
        SET s.`State` = 'dropped',
            s.`DropReason` = CASE
                WHEN s.`PayerUserID` IS NULL THEN 'payerGone'
                WHEN c.`Status` IN ('cancelled', 'written_off') THEN c.`Status`
                WHEN c.`Status` = 'paid' OR c.`PaidCents` >= c.`AmountCents` THEN 'paid'
                WHEN k.`Status` <> 'active' THEN 'notActive'
                ELSE 'paused' END
        WHERE s.`State` = 'queued'
          AND (s.`PayerUserID` IS NULL OR c.`Status` NOT IN ('open', 'partly') OR c.`PaidCents` >= c.`AmountCents` OR k.`Status` <> 'active'
               OR EXISTS (SELECT 1 FROM `DunningPauses` p WHERE p.`MemberID` = s.`MemberID` AND p.`EndedAt` IS NULL
                          AND p.`FromDate` <= s.`RunDay` AND p.`Until` >= s.`RunDay`));
    INSERT INTO `tmpDunningClaimPairs` (`PayerUserID`, `MemberID`, `RunDay`)
        SELECT s.`PayerUserID`, s.`MemberID`, s.`RunDay`
        FROM `DunningSent` s
        WHERE s.`State` = 'queued' AND s.`PayerUserID` IS NOT NULL
        GROUP BY s.`PayerUserID`, s.`MemberID`, s.`RunDay`
        ORDER BY MIN(s.`SentID`)
        LIMIT mylimit;
    INSERT INTO `tmpDunningClaim` (`SentID`)
        SELECT s.`SentID` FROM `DunningSent` s
        INNER JOIN `tmpDunningClaimPairs` t ON t.`PayerUserID` = s.`PayerUserID` AND t.`MemberID` = s.`MemberID` AND t.`RunDay` = s.`RunDay`
        WHERE s.`State` = 'queued';
    UPDATE `DunningSent` s INNER JOIN `tmpDunningClaim` t ON t.`SentID` = s.`SentID`
        SET s.`State` = 'sending', s.`ClaimedAt` = NOW();
    COMMIT;
    SELECT 'items' AS _set, s.`SentID`, s.`ClubID`, s.`MemberID`, s.`PayerUserID`, s.`RunDay`, s.`StepKey`, s.`Round`, s.`Push`, s.`Email`, s.`WithSlip`,
        s.`WithCard`, s.`DaysFromDue`, ds.`TextHr`, ds.`TextEn`,
        u.`Email` AS `Address`, u.`LangID`, u.`Name` AS `PayerName`, u.`Surname` AS `PayerSurname`,
        IF(g.`GuardianID` IS NULL, 0, 1) AS `PayerIsHelper`,
        IF(g.`GuardianID` IS NULL, v.`MemberAddress`, '') AS `PayerStreet`,
        IF(g.`GuardianID` IS NULL, TRIM(CONCAT(v.`MemberPostalCode`, ' ', v.`MemberCity`)), '') AS `PayerCity`,
        v.`ChargeID`, v.`Kind`, v.`PlanName`, v.`Period`, v.`OpenCents`, v.`DueDate`, v.`Model`, v.`Reference`,
        v.`MemberNo`, v.`MemberName`, v.`MemberSurname`, v.`ClubName`, v.`RecipientName`, v.`RecipientStreet`, v.`RecipientCity`, v.`Iban`, v.`SlipState`
        FROM `tmpDunningClaim` t
        INNER JOIN `DunningSent` s ON s.`SentID` = t.`SentID`
        INNER JOIN `Users` u ON u.`UserID` = s.`PayerUserID`
        INNER JOIN `SlipCharges` v ON v.`ChargeID` = s.`ChargeID`
        LEFT JOIN `DunningSteps` ds ON ds.`ClubID` = s.`ClubID` AND ds.`StepKey` = s.`StepKey`
        LEFT JOIN `Guardians` g ON g.`ChildPersonID` = v.`PersonID` AND g.`AdultUserID` = s.`PayerUserID` AND g.`EndedAt` IS NULL AND g.`Level` = 'helper'
        ORDER BY s.`PayerUserID`, s.`MemberID`, s.`RunDay`, v.`DueDate`, s.`SentID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningClaimPairs`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningClaim`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
