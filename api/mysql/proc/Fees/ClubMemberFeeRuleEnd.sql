USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberFeeRuleEnd`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberFeeRuleEnd`(
    IN _UserID INT UNSIGNED,
    IN _RuleID INT UNSIGNED
)
MyProc:BEGIN
    -- END A MEMBER'S DISCOUNT, EXEMPTION OR "ANOTHER PLAN" (PLAN §4.3 step 2; task 12): THE
    -- TREASURER OR THE PRESIDENT. The row stays, ended (a rule is never edited or deleted: the
    -- card can still say why a past charge was lower); charges drafted from now on ignore it.
    -- Codes: 117616 no such rule of a club of yours (or already ended) | 117002 | 117003 | 117004.
    -- Sets: rule { RuleID, ClubID, MemberID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    SELECT r.`ClubID`, r.`MemberID` INTO myclub, mymember FROM `MemberFeeRules` r WHERE r.`RuleID` = _RuleID AND r.`EndedAt` IS NULL LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117616 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117616 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MemberFeeRules` SET `EndedAt` = NOW(), `EndedByUserID` = _UserID WHERE `RuleID` = _RuleID AND `EndedAt` IS NULL;
    SELECT 'rule' AS _set, _RuleID AS `RuleID`, myclub AS `ClubID`, mymember AS `MemberID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
