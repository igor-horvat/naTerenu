USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DunningCandidatesFill`;
DELIMITER $$
CREATE PROCEDURE `DunningCandidatesFill`(
    IN _ClubID INT UNSIGNED,
    IN _Day    DATE               -- the daily job's day (Zagreb's), or the preview's
)
MyProc:BEGIN
    -- WHO WOULD GET WHICH REMINDER ON _Day, AND WHY NOT -- THE ONE PLACE THE RULE LIVES (PLAN §4.6 steps
    -- 1, 2, 3 and 5; task 15): the daily step (DunningRun) sends the rows this marks 'due'; the treasurer's
    -- preview (ClubDunningGet) shows all of them. dunningRules.ts holds the pure twins (stepFor,
    -- statementStop); dunning.spec.ts and dunning.db.spec.ts hold them together.
    --
    -- THE CLUB (tmpDunningClub, one row): Stop
    --   notActive     the club may not send to parents (ClubSendCheck 'parents': setup, paused, closed)
    --   noStatement   it has an active bank account and NO statement was ever imported
    --   statementOld  the last import is MORE THAN 10 DAYS before _Day (STATEMENT_MAX_AGE_DAYS): the
    --                 treasurer imports first, so nobody is reminded of a fee paid at the bank
    --   ''            it may send (a club with no bank account takes cash only: nothing to import)
    -- THE CHARGES (tmpDunning, one row per open fee / opening debt with a step REACHED on _Day): Days =
    -- _Day - due date; THE HIGHEST STEP REACHED (a step that is off is skipped):
    --   monthly  Days >= warning.Days + monthly.Days       Round = (Days - warning.Days) DIV monthly.Days
    --   warning  Days >= warning.Days
    --   after    Days >= after.Days
    --   before   before.Days <= Days < 0, for a charge issued before that window opened (a charge issued
    --            inside it just got its slip)
    -- and its Status, in this order:
    --   sent       that step (and round) of this charge already went -- ONCE PER STEP: any DunningSent row
    --   stopped    the club's Stop
    --   paused     the member's reminders are paused on _Day (DunningPauses)
    --   paidToday  the charge got a payment on _Day (or later): an active allocation made that day, or a
    --              payment dated that day
    --   noPayer    nobody to send it to (MemberPayersFill: the member of full age, the named payer, the
    --              guardians -- never the child's own address)
    --   due        it goes
    -- A cancelled, written-off or paid charge is not here at all; nor an opening credit.
    -- THE PAYERS (tmpDunningPayers: MemberID, UserID, Via) of every member not 'sent'.
    -- Internal (no caller check); fills the three temporary tables, the caller drops them.
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mysend INT DEFAULT 0;
    DECLARE myaccounts INT UNSIGNED DEFAULT 0;
    DECLARE mylast DATETIME DEFAULT NULL;
    DECLARE myage INT DEFAULT NULL;
    DECLARE mystop VARCHAR(16) DEFAULT '';
    DECLARE myb_on, mya_on, myw_on, mym_on TINYINT UNSIGNED DEFAULT 0;
    DECLARE myb_days, mya_days, myw_days, mym_days SMALLINT DEFAULT 0;
    DECLARE myb_push, myb_mail, myb_slip, myb_card, mya_push, mya_mail, mya_slip, mya_card TINYINT UNSIGNED DEFAULT 0;
    DECLARE myw_push, myw_mail, myw_slip, myw_card, mym_push, mym_mail, mym_slip, mym_card TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT DISTINCT d.`MemberID` FROM `tmpDunningMembers` d ORDER BY d.`MemberID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;

    CALL `DunningStepsFill`(_ClubID);
    SELECT s.`Enabled`, s.`Days`, s.`Push`, s.`Email`, s.`WithSlip`, s.`WithCard` INTO myb_on, myb_days, myb_push, myb_mail, myb_slip, myb_card
        FROM `tmpDunningSteps` s WHERE s.`StepKey` = 'before';
    SELECT s.`Enabled`, s.`Days`, s.`Push`, s.`Email`, s.`WithSlip`, s.`WithCard` INTO mya_on, mya_days, mya_push, mya_mail, mya_slip, mya_card
        FROM `tmpDunningSteps` s WHERE s.`StepKey` = 'after';
    SELECT s.`Enabled`, s.`Days`, s.`Push`, s.`Email`, s.`WithSlip`, s.`WithCard` INTO myw_on, myw_days, myw_push, myw_mail, myw_slip, myw_card
        FROM `tmpDunningSteps` s WHERE s.`StepKey` = 'warning';
    SELECT s.`Enabled`, s.`Days`, s.`Push`, s.`Email`, s.`WithSlip`, s.`WithCard` INTO mym_on, mym_days, mym_push, mym_mail, mym_slip, mym_card
        FROM `tmpDunningSteps` s WHERE s.`StepKey` = 'monthly';
    SET mym_days = GREATEST(IFNULL(mym_days, 30), 1);

    -- ---- the club: may it send, and is the bank's word fresh enough? ----------------------------------
    CALL `ClubSendCheck`(_ClubID, 'parents', mysend);
    SET myaccounts = (SELECT COUNT(*) FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID AND b.`Active` = 1);
    SET mylast = (SELECT MAX(s.`ImportedAt`) FROM `BankStatements` s WHERE s.`ClubID` = _ClubID);
    SET myage = IF(mylast IS NULL, NULL, DATEDIFF(_Day, DATE(mylast)));
    SET mystop = CASE WHEN IFNULL(mysend, 117009) <> 0 THEN 'notActive'
                      WHEN myaccounts > 0 AND mylast IS NULL THEN 'noStatement'
                      WHEN myaccounts > 0 AND myage > 10 THEN 'statementOld'
                      ELSE '' END;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningClub`;
    CREATE TEMPORARY TABLE `tmpDunningClub` (
        `ClubID` INT UNSIGNED NOT NULL PRIMARY KEY, `SendCode` INT NOT NULL, `Accounts` INT UNSIGNED NOT NULL,
        `LastImportAt` DATETIME NULL, `ImportAgeDays` INT NULL, `Stop` VARCHAR(16) NOT NULL
    ) ENGINE=MEMORY;
    INSERT INTO `tmpDunningClub` VALUES (_ClubID, IFNULL(mysend, 117009), myaccounts, mylast, myage, mystop);

    -- ---- the charges at a step ------------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS `tmpDunning`;
    CREATE TEMPORARY TABLE `tmpDunning` (
        `ChargeID`   INT UNSIGNED NOT NULL PRIMARY KEY,
        `MemberID`   INT UNSIGNED NOT NULL,
        `DueDate`    DATE NOT NULL,
        `EntryDate`  DATE NOT NULL,
        `OpenCents`  INT UNSIGNED NOT NULL,
        `Days`       INT NOT NULL,
        `StepKey`    VARCHAR(8) COLLATE utf8mb4_unicode_ci NULL,
        `Round`      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        `Push`       TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Email`      TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `WithSlip`   TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `WithCard`   TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Status`     VARCHAR(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'due',
        `PauseUntil` DATE NULL,
        KEY (`MemberID`)
    ) ENGINE=MEMORY;
    INSERT INTO `tmpDunning` (`ChargeID`, `MemberID`, `DueDate`, `EntryDate`, `OpenCents`, `Days`, `StepKey`)
        SELECT x.`ChargeID`, x.`MemberID`, x.`DueDate`, x.`EntryDate`, x.`OpenCents`, x.`Days`, x.`StepKey`
        FROM (SELECT c.`ChargeID`, c.`MemberID`, c.`DueDate`, c.`EntryDate`, CAST(c.`AmountCents` - c.`PaidCents` AS UNSIGNED) AS `OpenCents`,
                     DATEDIFF(_Day, c.`DueDate`) AS `Days`,
                     CASE WHEN mym_on = 1 AND DATEDIFF(_Day, c.`DueDate`) >= myw_days + mym_days THEN 'monthly'
                          WHEN myw_on = 1 AND DATEDIFF(_Day, c.`DueDate`) >= myw_days THEN 'warning'
                          WHEN mya_on = 1 AND DATEDIFF(_Day, c.`DueDate`) >= mya_days THEN 'after'
                          WHEN myb_on = 1 AND DATEDIFF(_Day, c.`DueDate`) >= myb_days AND DATEDIFF(_Day, c.`DueDate`) < 0
                               AND c.`EntryDate` < c.`DueDate` + INTERVAL myb_days DAY THEN 'before'
                          ELSE NULL END AS `StepKey`
              FROM `Charges` c
              WHERE c.`ClubID` = _ClubID AND c.`Kind` IN ('fee', 'opening') AND c.`Status` IN ('open', 'partly')
                AND c.`AmountCents` > c.`PaidCents`) x
        WHERE x.`StepKey` IS NOT NULL;
    UPDATE `tmpDunning` t
        SET t.`Round` = IF(t.`StepKey` = 'monthly', FLOOR((t.`Days` - myw_days) / mym_days), 0),
            t.`Push` = CASE t.`StepKey` WHEN 'before' THEN myb_push WHEN 'after' THEN mya_push WHEN 'warning' THEN myw_push ELSE mym_push END,
            t.`Email` = CASE t.`StepKey` WHEN 'before' THEN myb_mail WHEN 'after' THEN mya_mail WHEN 'warning' THEN myw_mail ELSE mym_mail END,
            t.`WithSlip` = CASE t.`StepKey` WHEN 'before' THEN myb_slip WHEN 'after' THEN mya_slip WHEN 'warning' THEN myw_slip ELSE mym_slip END,
            t.`WithCard` = CASE t.`StepKey` WHEN 'before' THEN myb_card WHEN 'after' THEN mya_card WHEN 'warning' THEN myw_card ELSE mym_card END,
            t.`PauseUntil` = (SELECT MAX(p.`Until`) FROM `DunningPauses` p
                              WHERE p.`MemberID` = t.`MemberID` AND p.`EndedAt` IS NULL AND p.`FromDate` <= _Day AND p.`Until` >= _Day);
    UPDATE `tmpDunning` t
        SET t.`Status` = CASE
            WHEN EXISTS (SELECT 1 FROM `DunningSent` s WHERE s.`ChargeID` = t.`ChargeID` AND s.`StepKey` = t.`StepKey` AND s.`Round` = t.`Round`) THEN 'sent'
            WHEN mystop <> '' THEN 'stopped'
            WHEN t.`PauseUntil` IS NOT NULL THEN 'paused'
            WHEN EXISTS (SELECT 1 FROM `PaymentAllocations` a LEFT JOIN `Payments` p ON p.`PaymentID` = a.`PaymentID`
                         WHERE a.`ChargeID` = t.`ChargeID` AND a.`Status` = 'active' AND (DATE(a.`CreatedAt`) >= _Day OR p.`PaidOn` >= _Day)) THEN 'paidToday'
            ELSE 'due' END;

    -- ---- the payers of each member that may still get something ----------------------------------------
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningMembers`;
    CREATE TEMPORARY TABLE `tmpDunningMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpDunningMembers` (`MemberID`) SELECT t.`MemberID` FROM `tmpDunning` t WHERE t.`Status` <> 'sent';
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningPayers`;
    CREATE TEMPORARY TABLE `tmpDunningPayers` (
        `MemberID` INT UNSIGNED NOT NULL, `UserID` INT UNSIGNED NOT NULL, `Via` VARCHAR(10) NOT NULL,
        PRIMARY KEY (`MemberID`, `UserID`)
    ) ENGINE=MEMORY;
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO mymember;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `MemberPayersFill`(mymember);
        INSERT INTO `tmpDunningPayers` (`MemberID`, `UserID`, `Via`) SELECT mymember, p.`UserID`, p.`Via` FROM `tmpMemberPayers` p;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    DROP TEMPORARY TABLE IF EXISTS `tmpMemberPayers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningMembers`;
    UPDATE `tmpDunning` t LEFT JOIN (SELECT DISTINCT p.`MemberID` FROM `tmpDunningPayers` p) h ON h.`MemberID` = t.`MemberID`
        SET t.`Status` = 'noPayer'
        WHERE t.`Status` = 'due' AND h.`MemberID` IS NULL;
END $$

DELIMITER ;
