USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberFeeRuleAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberFeeRuleAdd`(
    IN _UserID      INT UNSIGNED,
    IN _MemberID    INT UNSIGNED,
    IN _Kind        VARCHAR(12),     -- discount | exempt | other_plan
    IN _FeePlanID   INT UNSIGNED,    -- 0 = every plan
    IN _Percent     INT UNSIGNED,    -- a discount: 0..100
    IN _AmountCents INT UNSIGNED,    -- a discount: cents off
    IN _Reason      VARCHAR(12),     -- sibling | social | scholarship | other
    IN _ReasonText  VARCHAR(200),
    IN _FromDate    DATE,
    IN _ToDate      DATE,
    IN _OtherPlanID INT UNSIGNED     -- other_plan: the plan the member pays instead
)
MyProc:BEGIN
    -- WHAT ONE MEMBER PAYS DIFFERENTLY (PLAN §4.3 step 2; task 12): THE TREASURER OR THE PRESIDENT
    -- sets a discount (percent and / or amount), an exemption from-to, or another plan -- always
    -- with a reason (`other` needs its text). It holds for charges drafted from now on; an issued
    -- charge is not touched. The club comes from the member's row, never from the request.
    -- Codes: 117501 no such member of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117615 the rule (the kind, a discount with nothing off, a percent above 100, the
    --          dates the wrong way round, the reason, a plan that is not this club's, the same
    --          plan twice).
    -- Sets: rule { RuleID, ClubID, MemberID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myplan INT UNSIGNED DEFAULT NULLIF(IFNULL(_FeePlanID, 0), 0);
    DECLARE myother INT UNSIGNED DEFAULT NULLIF(IFNULL(_OtherPlanID, 0), 0);
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytext VARCHAR(200) DEFAULT LEFT(TRIM(IFNULL(_ReasonText, '')), 200);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberFeeRuleAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('discount', 'exempt', 'other_plan')
            OR IFNULL(_Reason, '') NOT IN ('sibling', 'social', 'scholarship', 'other')
            OR (_Reason = 'other' AND mytext = '')
            OR (_FromDate IS NOT NULL AND _ToDate IS NOT NULL AND _ToDate < _FromDate)
            OR (_Kind = 'discount' AND (IFNULL(_Percent, 0) > 100 OR (IFNULL(_Percent, 0) = 0 AND IFNULL(_AmountCents, 0) = 0)))
            OR (_Kind = 'other_plan' AND (myother IS NULL OR myother <=> myplan))
            OR (myplan IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `FeePlans` p WHERE p.`FeePlanID` = myplan AND p.`ClubID` = myclub))
            OR (_Kind = 'other_plan' AND NOT EXISTS (SELECT 1 FROM `FeePlans` p WHERE p.`FeePlanID` = myother AND p.`ClubID` = myclub)) THEN
        SELECT 117615 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    INSERT INTO `MemberFeeRules` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `Percent`, `AmountCents`, `Reason`, `ReasonText`, `FromDate`, `ToDate`,
            `OtherPlanID`, `ByUserID`, `ByName`)
        VALUES (myclub, _MemberID, _Kind, myplan, IF(_Kind = 'discount', IFNULL(_Percent, 0), 0), IF(_Kind = 'discount', IFNULL(_AmountCents, 0), 0),
            _Reason, mytext, _FromDate, _ToDate, IF(_Kind = 'other_plan', myother, NULL), _UserID, IFNULL(mybyname, ''));
    SET @myrule = LAST_INSERT_ID();
    COMMIT;
    SELECT 'rule' AS _set, @myrule AS `RuleID`, myclub AS `ClubID`, _MemberID AS `MemberID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
