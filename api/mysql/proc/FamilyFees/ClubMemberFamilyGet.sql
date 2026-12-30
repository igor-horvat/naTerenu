USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberFamilyGet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberFamilyGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- A MEMBER'S FAMILY FOR THE TREASURER (task 77, PLAN §4.22 steps 4 and 7): the treasurer and the president. The member and
    -- the brothers and sisters for the club (FamilySiblingsFill: members sharing a payer), each with their open charges and
    -- credit -- for one cash entry for the family and for moving a credit -- and, per sibling, the common payers by NAME (who
    -- may agree to a transfer; never a contact). GET /fees/members/:id/family.
    -- Codes: 117501 | 117002. Sets: members { MemberID, MemberNo, Name, Surname, LeftDate, IsAnchor, CreditCents, OpenCents },
    --        charges { ChargeID, MemberID, Kind, PlanName, Period, DueDate, OpenCents, Reference }, payers { MemberID, UserID, Name }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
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
    CALL `FamilySiblingsFill`(_MemberID);
    INSERT IGNORE INTO `tmpFamilySiblings` (`MemberID`) VALUES (_MemberID);
    SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`LeftDate`, IF(m.`MemberID` = _MemberID, 1, 0) AS `IsAnchor`,
        CAST(IFNULL(cr.`CreditCents`, 0) AS SIGNED) AS `CreditCents`,
        CAST(IFNULL((SELECT SUM(ch.`AmountCents` - ch.`PaidCents`) FROM `Charges` ch
                     WHERE ch.`MemberID` = m.`MemberID` AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly')), 0) AS UNSIGNED) AS `OpenCents`
        FROM `tmpFamilySiblings` f INNER JOIN `ClubMembers` m ON m.`MemberID` = f.`MemberID`
        LEFT JOIN `MemberCredits` cr ON cr.`MemberID` = m.`MemberID`
        ORDER BY (m.`MemberID` = _MemberID) DESC, m.`Name`, m.`Surname`;
    SELECT 'charges' AS _set, ch.`ChargeID`, ch.`MemberID`, ch.`Kind`, ch.`PlanName`, ch.`Period`, ch.`DueDate`,
        CAST(ch.`AmountCents` - ch.`PaidCents` AS UNSIGNED) AS `OpenCents`, ch.`Reference`
        FROM `tmpFamilySiblings` f INNER JOIN `Charges` ch ON ch.`MemberID` = f.`MemberID`
        WHERE ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`
        ORDER BY ch.`DueDate`, ch.`ChargeID`;
    SELECT 'payers' AS _set, s.`MemberID`, s.`UserID`, LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) AS `Name`
        FROM `tmpSiblingPayers` s INNER JOIN `Users` u ON u.`UserID` = s.`UserID`
        ORDER BY s.`MemberID`, u.`Name`, u.`Surname`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamilySiblings`;
    DROP TEMPORARY TABLE IF EXISTS `tmpSiblingPayers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
