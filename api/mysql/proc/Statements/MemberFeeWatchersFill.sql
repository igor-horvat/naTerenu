USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberFeeWatchersFill`;
DELIMITER $$
CREATE PROCEDURE `MemberFeeWatchersFill`(
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- WHO SEES THIS MEMBER'S FEES IN THE APP (PLAN §4.5 step 6: "the guardians see 'Plaćeno' within the
    -- same minute"; task 14): the accounts MemberFeesAccessCheck lets in -- the member's own account,
    -- every guardian (level full), and a helper who is the named payer -- so the API can tell their
    -- open apps on the socket (`fees:changed` to user:<id>; the app then reads its fees again). ONLY
    -- WHILE THE CLUB MAY SEND TO PARENTS (ClubSendCheck 'parents': active): in setup nobody hears.
    -- Fills the temporary table tmpFeeWatchers (UserID, MemberID) -- appends, so a caller can fill it
    -- for several members; the caller creates nothing and drops it after selecting it.
    -- Internal: no transaction of its own.
    DECLARE myclub, myperson INT UNSIGNED DEFAULT 0;
    DECLARE mypayer INT UNSIGNED DEFAULT NULL;
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CREATE TEMPORARY TABLE IF NOT EXISTS `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL,
        PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    SELECT m.`ClubID`, IFNULL(m.`PersonID`, 0), m.`PayerUserID` INTO myclub, myperson, mypayer FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 OR IFNULL(myperson, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `tmpFeeWatchers` (`UserID`, `MemberID`)
        SELECT p.`UserID`, _MemberID FROM `Persons` p WHERE p.`PersonID` = myperson AND p.`UserID` IS NOT NULL;
    INSERT IGNORE INTO `tmpFeeWatchers` (`UserID`, `MemberID`)
        SELECT g.`AdultUserID`, _MemberID FROM `Guardians` g
        WHERE g.`ChildPersonID` = myperson AND g.`EndedAt` IS NULL AND (g.`Level` = 'full' OR g.`AdultUserID` = IFNULL(mypayer, 0));
END $$

DELIMITER ;
