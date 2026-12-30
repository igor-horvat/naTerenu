USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilySlipGet`;
DELIMITER $$
CREATE PROCEDURE `FamilySlipGet`(
    IN _UserID       INT UNSIGNED,
    IN _FamilySlipID INT UNSIGNED
)
MyProc:BEGIN
    -- A FAMILY SLIP (task 77): ONLY ITS MAKER sees it -- another guardian of one of the children sees that child's charges and
    -- who paid them (MemberFeesMineGet), never this slip, which may name a half-brother's charges. The state says whether it may
    -- still be paid as it is (open), was paid, or CHANGED (a charge paid separately, partly, cancelled): then the app offers to
    -- make it again (FamilySlipRemake). GET /fees/mine/family-slips/:id (+ /pdf).
    -- Codes: 118163 not found / not yours (403). Sets: FamilySlipSets' slip, charges.
    IF NOT EXISTS (SELECT 1 FROM `FamilySlips` f WHERE f.`FamilySlipID` = _FamilySlipID AND f.`ByUserID` = _UserID AND IFNULL(_UserID, 0) > 0) THEN
        SELECT 118163 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `FamilySlipSets`(_FamilySlipID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
