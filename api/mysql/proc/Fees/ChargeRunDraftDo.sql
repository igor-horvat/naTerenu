USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChargeRunDraftDo`;
DELIMITER $$
CREATE PROCEDURE `ChargeRunDraftDo`(
    IN  _ClubID   INT UNSIGNED,
    IN  _Period   CHAR(6),
    IN  _ByUserID INT UNSIGNED,      -- NULL = the daily job
    IN  _ByName   VARCHAR(101),
    OUT _RunID    INT UNSIGNED,      -- the draft; 0 = nothing to charge (no draft is kept)
    OUT _Lines    INT UNSIGNED
)
MyProc:BEGIN
    -- DRAFT (OR REFRESH) A CLUB'S CHARGE RUN FOR A PERIOD (PLAN §4.3 step 3; task 12) -- the one
    -- place a draft's lines are worked out; called by ClubChargeRunDraft (the treasurer) and
    -- ChargeRunsDaily (the job), INSIDE THE CALLER'S TRANSACTION.
    -- The club's one draft for the period is found or made; FeeRunCandidates says who is charged
    -- which plan; a line the treasurer corrected (Edited) STAYS as it is while its pair is still a
    -- candidate, every other line is worked out again (FeeMemberPlanAmount: the amount, the
    -- discounts, an exemption), so a member who left, a new member and a changed rule all show.
    -- The due date: the plan's due day in the period's month (a one-off: its date).
    -- A draft that ends with nothing to issue (no line, or only exemptions) and nothing corrected by
    -- hand is deleted (_RunID 0): nothing to charge.
    -- NOBODY OWES A DRAFT. Internal: selects nothing.
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mymember, myplan, mybase, mydisc, myamount INT UNSIGNED DEFAULT 0;
    DECLARE myexempt, myisnew TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrules JSON DEFAULT NULL;
    DECLARE mydue DATE DEFAULT NULL;
    DECLARE myfirst DATE DEFAULT STR_TO_DATE(CONCAT(_Period, '01'), '%Y%m%d');
    DECLARE mycur CURSOR FOR
        SELECT c.`MemberID`, c.`FeePlanID`
        FROM tmp_fee_cand c
        LEFT JOIN `ChargeRunLines` l ON l.`RunID` = _RunID AND l.`MemberID` = c.`MemberID` AND l.`FeePlanID` = c.`FeePlanID`
        WHERE l.`LineID` IS NULL
        ORDER BY c.`MemberID`, c.`FeePlanID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _RunID = 0, _Lines = 0;
    SET _RunID = IFNULL((SELECT MAX(r.`RunID`) FROM `ChargeRuns` r WHERE r.`ClubID` = _ClubID AND r.`Period` = _Period AND r.`Status` = 'draft'), 0);
    IF _RunID = 0 THEN
        INSERT INTO `ChargeRuns` (`ClubID`, `Period`, `Status`, `DraftedByUserID`, `DraftedByName`)
            VALUES (_ClubID, _Period, 'draft', _ByUserID, IFNULL(_ByName, ''));
        SET _RunID = LAST_INSERT_ID();
    ELSE
        UPDATE `ChargeRuns` SET `RefreshedAt` = NOW() WHERE `RunID` = _RunID;
    END IF;
    CALL `FeeRunCandidates`(_ClubID, _Period);
    DELETE l FROM `ChargeRunLines` l
        LEFT JOIN tmp_fee_cand c ON c.`MemberID` = l.`MemberID` AND c.`FeePlanID` = l.`FeePlanID`
        WHERE l.`RunID` = _RunID AND (l.`Edited` = 0 OR c.`MemberID` IS NULL);
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO mymember, myplan;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `FeeMemberPlanAmount`(mymember, myplan, _Period, mybase, mydisc, myamount, myexempt, myrules);
        SET mydue = IFNULL((SELECT IF(p.`Rhythm` = 'one_off' AND p.`OneOffDate` IS NOT NULL, p.`OneOffDate`,
                                      myfirst + INTERVAL (LEAST(GREATEST(p.`DueDay`, 1), 28) - 1) DAY)
                            FROM `FeePlans` p WHERE p.`FeePlanID` = myplan LIMIT 1), myfirst);
        SET myisnew = IF(EXISTS (SELECT 1 FROM `Charges` ch WHERE ch.`MemberID` = mymember AND ch.`FeePlanID` = myplan), 0, 1);
        INSERT INTO `ChargeRunLines` (`RunID`, `ClubID`, `MemberID`, `FeePlanID`, `BaseCents`, `DiscountCents`, `AmountCents`, `DueDate`, `Rules`, `Exempt`, `IsNew`)
            VALUES (_RunID, _ClubID, mymember, myplan, mybase, mydisc, myamount, mydue, myrules, myexempt, myisnew);
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    DROP TEMPORARY TABLE IF EXISTS tmp_fee_cand;
    DROP TEMPORARY TABLE IF EXISTS tmp_fee_plans;
    SET _Lines = (SELECT COUNT(*) FROM `ChargeRunLines` l WHERE l.`RunID` = _RunID);
    -- nothing that could be issued and nothing the treasurer touched (only exemptions, say): no draft
    IF NOT EXISTS (SELECT 1 FROM `ChargeRunLines` l WHERE l.`RunID` = _RunID AND ((l.`Exempt` = 0 AND l.`AmountCents` > 0) OR l.`Edited` = 1)) THEN
        SET _Lines = 0;
        DELETE FROM `ChargeRuns` WHERE `RunID` = _RunID AND `Status` = 'draft';
        SET _RunID = 0;
    END IF;
END $$

DELIMITER ;
