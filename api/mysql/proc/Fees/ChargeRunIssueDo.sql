USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChargeRunIssueDo`;
DELIMITER $$
CREATE PROCEDURE `ChargeRunIssueDo`(
    IN  _RunID    INT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,      -- NULL = the daily job ("issue automatically")
    IN  _ByName   VARCHAR(101),
    IN  _Auto     TINYINT UNSIGNED,
    OUT _Issued   INT UNSIGNED,
    OUT _Total    BIGINT UNSIGNED
)
MyProc:BEGIN
    -- ISSUE A DRAFT: ITS LINES BECOME CHARGES (PLAN §4.3 steps 3 and 4, §4.4 step 1; task 12) --
    -- the one place a run's charges are made; called by ClubChargeRunIssue and ChargeRunsDaily
    -- INSIDE THE CALLER'S TRANSACTION. A line becomes a charge when it is not left out, not an
    -- exemption, above zero, ITS MEMBER HAS NOT LEFT, and the pair has no live charge for the
    -- period (a season plan: in any period) -- so a repeated issue adds nothing. Each charge gets
    -- the plan's number, name and income type as they are now, and its reference (FeeReference).
    -- ONLY NOW IS ANYTHING OWED. Then THE SLIPS (task 13): SlipsMakeForRun queues one per charge and
    -- payer for the worker -- only in an ACTIVE club with a default account; in setup nothing is
    -- made (the board sees the sample). A member's CREDIT (task 14) pays each new charge first
    -- (MemberCreditApply), so a charge paid in full that way gets no slip. Internal: selects nothing.
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mymember, myplan, mymemberno, myplanno, mybase, mydisc, myamount INT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE mydue DATE DEFAULT NULL;
    DECLARE myname VARCHAR(80) DEFAULT '';
    DECLARE mytype VARCHAR(12) DEFAULT 'other';
    DECLARE myref VARCHAR(22) DEFAULT NULL;
    DECLARE myslips INT UNSIGNED DEFAULT 0;
    DECLARE myslipwhy VARCHAR(12) DEFAULT '';
    DECLARE mycredit INT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT l.`MemberID`, l.`FeePlanID`, m.`MemberNo`, p.`PlanNo`, p.`Name`, p.`IncomeType`, l.`BaseCents`, l.`DiscountCents`, l.`AmountCents`, l.`DueDate`
        FROM `ChargeRunLines` l
        INNER JOIN `ClubMembers` m ON m.`MemberID` = l.`MemberID`
        INNER JOIN `FeePlans` p ON p.`FeePlanID` = l.`FeePlanID`
        WHERE l.`RunID` = _RunID AND l.`Skip` = 0 AND l.`Exempt` = 0 AND l.`AmountCents` > 0 AND m.`LeftDate` IS NULL
          AND NOT EXISTS (SELECT 1 FROM `Charges` ch
                          WHERE ch.`MemberID` = l.`MemberID` AND ch.`Kind` = 'fee' AND ch.`PlanNo` = p.`PlanNo` AND ch.`Live` = 1
                            AND (p.`Rhythm` = 'season' OR ch.`Period` = myperiod))
        ORDER BY l.`LineID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _Issued = 0, _Total = 0;
    SELECT r.`ClubID`, r.`Period` INTO myclub, myperiod FROM `ChargeRuns` r WHERE r.`RunID` = _RunID AND r.`Status` = 'draft' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO mymember, myplan, mymemberno, myplanno, myname, mytype, mybase, mydisc, myamount, mydue;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `FeeReference`(mymemberno, myperiod, myplanno, myref);
        IF myref IS NOT NULL THEN
            INSERT IGNORE INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `RunID`, `Period`, `BaseCents`,
                    `DiscountCents`, `AmountCents`, `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
                VALUES (myclub, mymember, 'fee', myplan, myplanno, myname, mytype, _RunID, myperiod, mybase,
                    mydisc, myamount, mydue, CURDATE(), 'HR01', myref, 'open', _ByUserID, IFNULL(_ByName, ''));
            IF ROW_COUNT() > 0 THEN
                SET _Issued = _Issued + 1, _Total = _Total + myamount;
                -- task 14: the member's credit pays the new charge at once (before the slips are made)
                CALL `MemberCreditApply`(mymember, _ByUserID, _ByName, mycredit);
            END IF;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    UPDATE `ChargeRuns` SET `Status` = 'issued', `IssuedAt` = NOW(), `IssuedByUserID` = _ByUserID, `IssuedByName` = IFNULL(_ByName, ''),
           `Auto` = IF(IFNULL(_Auto, 0) = 1, 1, 0), `Lines` = _Issued, `TotalCents` = _Total
        WHERE `RunID` = _RunID;
    CALL `SlipsMakeForRun`(_RunID, myslips, myslipwhy);
END $$

DELIMITER ;
