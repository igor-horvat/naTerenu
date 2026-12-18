USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSlipsBatchGet`;
DELIMITER $$
CREATE PROCEDURE `ClubSlipsBatchGet`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _RunID    INT UNSIGNED,      -- 0 = any run
    IN _Period   CHAR(6),           -- '' = any period
    IN _GroupID  INT UNSIGNED,      -- 0 = every group (the member's groups NOW)
    IN _ChargeID INT UNSIGNED       -- 0 = every charge; one = that charge's slip only
)
MyProc:BEGIN
    -- THE BATCH PDF FOR PRINTING (PLAN §4.4 step 3: "a batch PDF for printing (srv), for clubs that
    -- still hand out paper"; task 13): THE TREASURER OR THE PRESIDENT. ONE SLIP PER OPEN CHARGE (paper
    -- goes home with the child, so one per charge, not per payer), in the order of the members'
    -- surnames. The payer printed is the club's own PAYER CONTACT (MemberContacts.IsPayer: what the
    -- treasurer sees), else the first payer with an account, else blank -- and NO ADDRESS (the
    -- treasurer does not see members' addresses; the payer's bank fills its own in). Only what may
    -- be paid now: an active or paused club (in setup the board sees the sample), a default account
    -- (117624). At most 1000 slips in one file (the controller refuses 1001: 117628). The controller
    -- audits it as fees.slips-batch.
    -- Codes: 117001 | 117002 | 117009 (setup) | 117624.
    -- Sets: slips [{ the printed columns, PayerName, PayerStreet '', PayerCity '' }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus NOT IN ('active', 'paused') THEN
        SELECT 117009 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSlipAccountCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'slips' AS _set, 'open' AS `State`, v.`ChargeID`, v.`ClubID`, v.`MemberID`, v.`Kind`, v.`PlanName`, v.`Period`,
        v.`AmountCents`, v.`PaidCents`, v.`OpenCents`, v.`DueDate`, v.`Model`, v.`Reference`, v.`MemberNo`, v.`MemberName`, v.`MemberSurname`,
        v.`ClubName`, v.`RecipientName`, v.`RecipientStreet`, v.`RecipientCity`, v.`Iban`,
        IFNULL((SELECT k.`Name` FROM `MemberContacts` k WHERE k.`MemberID` = v.`MemberID` AND k.`IsPayer` = 1 AND k.`Name` <> '' ORDER BY k.`Ord`, k.`ContactID` LIMIT 1),
            IFNULL((SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Slips` s INNER JOIN `Users` u ON u.`UserID` = s.`PayerUserID`
                    WHERE s.`ChargeID` = v.`ChargeID` AND s.`ReplacedAt` IS NULL ORDER BY s.`SlipID` LIMIT 1), '')) AS `PayerName`,
        '' AS `PayerStreet`, '' AS `PayerCity`
        FROM `SlipCharges` v
        WHERE v.`ClubID` = _ClubID AND v.`SlipState` = 'open'
          AND (IFNULL(_RunID, 0) = 0 OR v.`RunID` = _RunID)
          AND (IFNULL(_Period, '') = '' OR v.`Period` = _Period)
          AND (IFNULL(_ChargeID, 0) = 0 OR v.`ChargeID` = _ChargeID)
          AND (IFNULL(_GroupID, 0) = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = v.`MemberID` AND mg.`GroupID` = _GroupID AND mg.`ToDate` IS NULL))
        ORDER BY v.`MemberSurname`, v.`MemberName`, v.`MemberNo`, v.`DueDate`, v.`ChargeID`
        LIMIT 1001;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
