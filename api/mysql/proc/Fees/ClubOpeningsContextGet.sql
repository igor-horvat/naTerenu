USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubOpeningsContextGet`;
DELIMITER $$
CREATE PROCEDURE `ClubOpeningsContextGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- WHAT THE OPENING BALANCES' EXCEL IS CHECKED AGAINST (PLAN §4.3 step 5; task 12): THE
    -- TREASURER OR THE PRESIDENT -- the club's members by number, who left, who already has an
    -- opening balance. The check itself is checkOpeningRows() in fees/feeRules.ts.
    -- Codes: 117001 | 117002.
    -- Sets: members [{ MemberID, MemberNo, Name, Surname, HasLeft, HasOpening }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`,
        IF(EXISTS (SELECT 1 FROM `Charges` ch WHERE ch.`MemberID` = m.`MemberID` AND ch.`Kind` IN ('opening', 'opening_credit') AND ch.`Live` = 1), 1, 0) AS `HasOpening`
        FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID ORDER BY m.`MemberNo`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
