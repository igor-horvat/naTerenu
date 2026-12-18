USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeRunLineSet`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeRunLineSet`(
    IN _UserID      INT UNSIGNED,
    IN _LineID      INT UNSIGNED,
    IN _AmountCents INT UNSIGNED,    -- NULL = keep
    IN _DueDate     DATE,            -- NULL = keep
    IN _Skip        TINYINT UNSIGNED,-- NULL = keep; 1 = leave this line out of the issue
    IN _Reset       TINYINT UNSIGNED -- 1 = forget the correction: the line is worked out again
)
MyProc:BEGIN
    -- CORRECT A DRAFT'S LINE (PLAN §4.3 step 3: "corrects it"; task 12): THE TREASURER OR THE
    -- PRESIDENT changes the amount or the due date, or leaves the line out. Only in a DRAFT; the
    -- line is then `Edited`, and a refresh keeps it. _Reset works it out again from the plan and
    -- the member's rules.
    -- Codes: 117608 no such line of a club of yours | 117002 | 117003 | 117004 | 117607 the run is
    --        issued | 117618 the amount.
    -- Sets: line { LineID, RunID, ClubID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myrun, mymember, myplan, mybase, mydisc, myamount INT UNSIGNED DEFAULT 0;
    DECLARE myrunstatus VARCHAR(10) DEFAULT '';
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE myexempt TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrules JSON DEFAULT NULL;
    SELECT l.`ClubID`, l.`RunID`, l.`MemberID`, l.`FeePlanID`, r.`Status`, r.`Period` INTO myclub, myrun, mymember, myplan, myrunstatus, myperiod
        FROM `ChargeRunLines` l INNER JOIN `ChargeRuns` r ON r.`RunID` = l.`RunID` WHERE l.`LineID` = _LineID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117608 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117608 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myrunstatus <> 'draft' THEN
        SELECT 117607 AS exit_code; LEAVE MyProc;
    END IF;
    IF _AmountCents IS NOT NULL AND _AmountCents > 100000000 THEN
        SELECT 117618 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Reset, 0) = 1 THEN
        CALL `FeeMemberPlanAmount`(mymember, myplan, myperiod, mybase, mydisc, myamount, myexempt, myrules);
        UPDATE `ChargeRunLines` l INNER JOIN `FeePlans` p ON p.`FeePlanID` = l.`FeePlanID`
            SET l.`BaseCents` = mybase, l.`DiscountCents` = mydisc, l.`AmountCents` = myamount, l.`Exempt` = myexempt, l.`Rules` = myrules,
                l.`DueDate` = IF(p.`Rhythm` = 'one_off' AND p.`OneOffDate` IS NOT NULL, p.`OneOffDate`,
                                 STR_TO_DATE(CONCAT(myperiod, '01'), '%Y%m%d') + INTERVAL (LEAST(GREATEST(p.`DueDay`, 1), 28) - 1) DAY),
                l.`Skip` = 0, l.`Edited` = 0, l.`EditedByUserID` = NULL
            WHERE l.`LineID` = _LineID;
    ELSE
        UPDATE `ChargeRunLines` l
            SET l.`AmountCents` = IFNULL(_AmountCents, l.`AmountCents`),
                l.`DiscountCents` = IF(_AmountCents IS NULL, l.`DiscountCents`, IF(l.`BaseCents` > _AmountCents, l.`BaseCents` - _AmountCents, 0)),
                l.`Exempt` = IF(_AmountCents IS NULL, l.`Exempt`, 0),
                l.`DueDate` = IFNULL(_DueDate, l.`DueDate`),
                l.`Skip` = IF(_Skip IS NULL, l.`Skip`, IF(_Skip = 1, 1, 0)),
                l.`Edited` = 1, l.`EditedByUserID` = _UserID
            WHERE l.`LineID` = _LineID;
    END IF;
    SELECT 'line' AS _set, _LineID AS `LineID`, myrun AS `RunID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
