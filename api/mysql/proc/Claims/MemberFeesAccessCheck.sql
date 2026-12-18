USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberFeesAccessCheck`;
DELIMITER $$
CREATE PROCEDURE `MemberFeesAccessCheck`(
    IN  _UserID   INT UNSIGNED,
    IN  _MemberID INT UNSIGNED,
    OUT _Can      TINYINT UNSIGNED,   -- 1 = may see (and pay) this member's fees
    OUT _Level    VARCHAR(10)         -- MemberAccessCheck's level
)
MyProc:BEGIN
    -- "MAY THIS USER SEE THIS MEMBER'S FEES AND SLIPS" (PLAN §2.1: a helper has "not fees and slips
    -- unless a guardian names them a payer"; task 10): MemberAccessCheck, then
    --   own, full   yes
    --   helper      only as THE NAMED PAYER of that member (ClubMembers.PayerUserID)
    --   ''          no
    -- The fee procs of tasks 12-15 call this instead of repeating the rule. Internal.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SET _Can = 0;
    CALL `MemberAccessCheck`(_UserID, _MemberID, _Level, myclub);
    IF _Level IN ('own', 'full') THEN
        SET _Can = 1;
    ELSEIF _Level = 'helper' AND EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID AND m.`PayerUserID` = _UserID) THEN
        SET _Can = 1;
    END IF;
END $$

DELIMITER ;
