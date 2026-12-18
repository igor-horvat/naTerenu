USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberPayersFill`;
DELIMITER $$
CREATE PROCEDURE `MemberPayersFill`(
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- WHO GETS A MEMBER'S FEES (PLAN §2.1, §4.0 "nothing is ever sent to a child's own address
    -- about money"; task 10) -- THE one place; MemberPayersGet selects it, the slips (task 13:
    -- SlipsMakeForCharge) and the reminders (task 15) read the temporary table it fills. In this order:
    --   own       the member themself: an own account AND of full age by the record
    --   named     the payer a guardian named (ClubMembers.PayerUserID), while that adult is still
    --             tied to the member -- may be a helper
    --   guardian  every guardian (level full): the default
    -- A minor with an own account and no guardian has NO payer here (never the child's address);
    -- a record nobody claimed has none either: the treasurer then has only the club's own payer
    -- contacts (MemberContacts.IsPayer).
    -- Internal (no caller check). Fills the TEMPORARY TABLE tmpMemberPayers (UserID, Via); the
    -- caller drops it. No transaction of its own (a temporary table commits nothing), so it runs
    -- inside the caller's.
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE mypersonuser, mypayer INT UNSIGNED DEFAULT NULL;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE myadult TINYINT UNSIGNED DEFAULT 0;
    -- A lookup that finds nothing must not reach a caller's cursor loop (SlipsMakeForRun).
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DROP TEMPORARY TABLE IF EXISTS `tmpMemberPayers`;
    CREATE TEMPORARY TABLE `tmpMemberPayers` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `Via` VARCHAR(10) NOT NULL) ENGINE=MEMORY;
    SELECT m.`PersonID`, m.`PayerUserID`, m.`BirthDate` INTO myperson, mypayer, mybirth FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    SELECT p.`UserID` INTO mypersonuser FROM `Persons` p WHERE p.`PersonID` = myperson LIMIT 1;
    SET myadult = IF(mypersonuser IS NOT NULL AND mybirth IS NOT NULL AND TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) >= 18, 1, 0);
    IF mypayer IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Guardians` g
            WHERE g.`ChildPersonID` = myperson AND g.`AdultUserID` = mypayer AND g.`EndedAt` IS NULL) THEN
        SET mypayer = NULL;
    END IF;
    INSERT INTO `tmpMemberPayers` (`UserID`, `Via`)
        SELECT u.`UserID`, IF(myadult = 1, 'own', IF(mypayer IS NOT NULL, 'named', 'guardian'))
        FROM `Users` u
        WHERE u.`DeletedAt` IS NULL AND myperson IS NOT NULL
          AND ((myadult = 1 AND u.`UserID` = mypersonuser)
               OR (myadult = 0 AND mypayer IS NOT NULL AND u.`UserID` = mypayer)
               OR (myadult = 0 AND mypayer IS NULL AND EXISTS (SELECT 1 FROM `Guardians` g
                       WHERE g.`ChildPersonID` = myperson AND g.`AdultUserID` = u.`UserID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full')));
END $$

DELIMITER ;
