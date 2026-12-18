USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberPayersGet`;
DELIMITER $$
CREATE PROCEDURE `MemberPayersGet`(
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- WHO GETS A MEMBER'S FEES (PLAN §2.1, §4.0; task 10), as a result set. The rule itself is
    -- MemberPayersFill's (task 13 moved it there, so the slips read the same rule inside a
    -- transaction): own (the member of full age with an own account) | named (the payer a guardian
    -- named, while still tied; may be a helper) | guardian (every guardian). Never a minor's own address.
    -- Internal (no caller check: called by the jobs and by procs that checked their caller).
    -- Sets: payers [{ UserID, Name, Surname, Email, LangID, Via }].
    CALL `MemberPayersFill`(_MemberID);
    SELECT 'payers' AS _set, u.`UserID`, u.`Name`, u.`Surname`, u.`Email`, u.`LangID`, t.`Via`
        FROM `tmpMemberPayers` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        ORDER BY u.`UserID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMemberPayers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
