USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilyPickCheck`;
DELIMITER $$
CREATE PROCEDURE `FamilyPickCheck`(
    IN  _UserID INT UNSIGNED,
    OUT _ClubID INT UNSIGNED,
    OUT _Code   INT                -- 0 | 118161 fewer than 2 / more than 30, not open, not a slip's, two clubs | 118162 a member not yours to pay for
)
MyProc:BEGIN
    -- WHAT A PAYER MAY PUT ON ONE FAMILY SLIP (task 77; internal): reads tmpFamPick (ChargeID). 2 to 30 charges, each a charge a
    -- slip can be paid for now (SlipCharges' SlipState 'open' with something open: so the club is active or paused and has an
    -- account), all of ONE club, and every member one the caller may pay for (MemberFeesAccessCheck: own, a full guardian, a
    -- helper only as the named payer). familyFeesRules.ts pickRefusal() is its twin.
    DECLARE myn, myok, myclubs INT UNSIGNED DEFAULT 0;
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mycan TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ClubID = 0, _Code = 0;
    SELECT COUNT(*), IFNULL(SUM(IF(sc.`ChargeID` IS NOT NULL AND sc.`SlipState` = 'open' AND sc.`OpenCents` > 0, 1, 0)), 0), COUNT(DISTINCT sc.`ClubID`)
        INTO myn, myok, myclubs
        FROM `tmpFamPick` t LEFT JOIN `SlipCharges` sc ON sc.`ChargeID` = t.`ChargeID`;
    IF myn < 2 OR myn > 30 OR myok <> myn OR myclubs <> 1 THEN
        SET _Code = 118161; LEAVE MyProc;
    END IF;
    SET _ClubID = IFNULL((SELECT MIN(ch.`ClubID`) FROM `tmpFamPick` t INNER JOIN `Charges` ch ON ch.`ChargeID` = t.`ChargeID`), 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpFamPickMembers`;
    CREATE TEMPORARY TABLE `tmpFamPickMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpFamPickMembers` (`MemberID`) SELECT ch.`MemberID` FROM `tmpFamPick` t INNER JOIN `Charges` ch ON ch.`ChargeID` = t.`ChargeID`;
    SET mymember = IFNULL((SELECT MIN(p.`MemberID`) FROM `tmpFamPickMembers` p), 0);
    WHILE mymember > 0 DO
        SET mycan = 0;
        CALL `MemberFeesAccessCheck`(_UserID, mymember, mycan, mylevel);
        IF IFNULL(mycan, 0) = 0 THEN
            SET _Code = 118162;
            DROP TEMPORARY TABLE IF EXISTS `tmpFamPickMembers`;
            LEAVE MyProc;
        END IF;
        SET mymember = IFNULL((SELECT MIN(p.`MemberID`) FROM `tmpFamPickMembers` p WHERE p.`MemberID` > mymember), 0);
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpFamPickMembers`;
END $$

DELIMITER ;
