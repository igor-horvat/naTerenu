USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargesList`;
DELIMITER $$
CREATE PROCEDURE `ClubChargesList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _Period  CHAR(6),             -- '' = every period
    IN _Status  VARCHAR(12),         -- '' all | unpaid (open + partly) | overdue | paid | cancelled | written_off
    IN _GroupID INT UNSIGNED,        -- 0 = every group (the member's groups NOW)
    IN _Search  VARCHAR(100)         -- a part of the name, the member number, or a reference
)
MyProc:BEGIN
    -- THE CLUB'S CHARGES (PLAN §4.3 step 4; task 12): THE TREASURER OR THE PRESIDENT -- with
    -- amounts, so nobody else (the secretary gets "owes / doesn't", a coach an icon: other procs).
    -- Codes: 117001 | 117002.
    -- Sets: charges (at most 3000), totals { Charges, AmountCents, PaidCents, OpenCents, OverdueCents }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysearch VARCHAR(100) DEFAULT TRIM(IFNULL(_Search, ''));
    DECLARE mylike VARCHAR(210) DEFAULT '';
    DECLARE myref VARCHAR(100) DEFAULT '';
    DECLARE mywhich VARCHAR(12) DEFAULT IFNULL(_Status, '');
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SET mylike = CONCAT('%', REPLACE(REPLACE(REPLACE(mysearch, '\\', '\\\\'), '%', '\\%'), '_', '\\_'), '%');
    -- a reference as typed: "HR01 7-202611-13", spaces anywhere
    SET myref = REPLACE(UPPER(mysearch), ' ', '');
    SET myref = IF(LEFT(myref, 4) = 'HR01', SUBSTRING(myref, 5), myref);
    DROP TEMPORARY TABLE IF EXISTS tmp_charge_ids;
    CREATE TEMPORARY TABLE tmp_charge_ids (`ChargeID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO tmp_charge_ids (`ChargeID`)
        SELECT ch.`ChargeID`
        FROM `Charges` ch INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        WHERE ch.`ClubID` = _ClubID AND ch.`Kind` IN ('fee', 'opening', 'opening_credit')
          AND (IFNULL(_Period, '') = '' OR ch.`Period` = _Period)
          AND (mywhich = ''
               OR (mywhich = 'unpaid' AND ch.`Status` IN ('open', 'partly') AND ch.`Kind` IN ('fee', 'opening'))
               OR (mywhich = 'overdue' AND ch.`Status` IN ('open', 'partly') AND ch.`Kind` IN ('fee', 'opening') AND ch.`DueDate` < CURDATE())
               OR (mywhich IN ('paid', 'cancelled', 'written_off') AND ch.`Status` = mywhich))
          AND (IFNULL(_GroupID, 0) = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL))
          AND (mysearch = '' OR m.`Name` LIKE mylike OR m.`Surname` LIKE mylike
               OR CONCAT(m.`Name`, ' ', m.`Surname`) LIKE mylike OR CONCAT(m.`Surname`, ' ', m.`Name`) LIKE mylike
               OR (mysearch REGEXP '^[0-9]{1,9}$' AND m.`MemberNo` = CAST(mysearch AS UNSIGNED))
               OR (myref <> '' AND ch.`Reference` = myref))
        ORDER BY ch.`Period` DESC, ch.`ChargeID` DESC
        LIMIT 3000;
    SELECT 'charges' AS _set, ch.`ChargeID`, ch.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`,
        ch.`Kind`, ch.`FeePlanID`, ch.`PlanNo`, ch.`PlanName`, ch.`IncomeType`, ch.`RunID`, ch.`Period`, ch.`BaseCents`, ch.`DiscountCents`,
        ch.`AmountCents`, ch.`PaidCents`, ch.`DueDate`, ch.`EntryDate`, ch.`Model`, ch.`Reference`, ch.`Status`, ch.`Reason`, ch.`StatusByName`,
        ch.`StatusAt`, ch.`IssuedByName`, ch.`IssuedAt`,
        IF(ch.`Status` IN ('open', 'partly') AND ch.`Kind` IN ('fee', 'opening') AND ch.`DueDate` < CURDATE(), 1, 0) AS `Overdue`
        FROM tmp_charge_ids t INNER JOIN `Charges` ch ON ch.`ChargeID` = t.`ChargeID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        ORDER BY ch.`Period` DESC, m.`Surname`, m.`Name`, ch.`PlanNo`, ch.`ChargeID`;
    SELECT 'totals' AS _set, COUNT(*) AS `Charges`,
        CAST(IFNULL(SUM(IF(ch.`Kind` IN ('fee', 'opening') AND ch.`Status` <> 'cancelled', ch.`AmountCents`, 0)), 0) AS UNSIGNED) AS `AmountCents`,
        CAST(IFNULL(SUM(IF(ch.`Kind` IN ('fee', 'opening') AND ch.`Status` <> 'cancelled', ch.`PaidCents`, 0)), 0) AS UNSIGNED) AS `PaidCents`,
        CAST(IFNULL(SUM(IF(ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly'), ch.`AmountCents` - ch.`PaidCents`, 0)), 0) AS UNSIGNED) AS `OpenCents`,
        CAST(IFNULL(SUM(IF(ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly') AND ch.`DueDate` < CURDATE(), ch.`AmountCents` - ch.`PaidCents`, 0)), 0) AS UNSIGNED) AS `OverdueCents`
        FROM tmp_charge_ids t INNER JOIN `Charges` ch ON ch.`ChargeID` = t.`ChargeID`;
    DROP TEMPORARY TABLE IF EXISTS tmp_charge_ids;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
