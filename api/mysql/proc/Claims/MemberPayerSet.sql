USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberPayerSet`;
DELIMITER $$
CREATE PROCEDURE `MemberPayerSet`(
    IN _UserID     INT UNSIGNED,
    IN _MemberID   INT UNSIGNED,
    IN _GuardianID INT UNSIGNED     -- the link of the adult who pays; 0 = every guardian (the default)
)
MyProc:BEGIN
    -- PAYERS PER MEMBER (PLAN §2.1 "unless a guardian names them a payer", §4.0; task 10): BY
    -- DEFAULT EVERY GUARDIAN gets the fees; A GUARDIAN CAN NAME ONE adult of the child -- another
    -- guardian, or A HELPER (baka who pays) -- and can go back to "everybody". Only a guardian
    -- (MemberAccessCheck 'full') or the member of full age themself ('own') may; a helper cannot.
    -- Who the slips go to is MemberPayersGet; whether a user may see the fees MemberFeesAccessCheck.
    -- Codes: 117501 | 117302 a helper | 117555 not an adult tied to this member.
    -- Sets: payer { MemberID, PayerGuardianID (0 = every guardian) }.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub, mypayer INT UNSIGNED DEFAULT 0;
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
    IF mylevel = '' THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'helper' THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`PersonID` INTO myperson FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(_GuardianID, 0) > 0 THEN
        SELECT g.`AdultUserID` INTO mypayer FROM `Guardians` g
            WHERE g.`GuardianID` = _GuardianID AND g.`ChildPersonID` = myperson AND g.`EndedAt` IS NULL LIMIT 1;
        IF IFNULL(mypayer, 0) = 0 THEN
            SELECT 117555 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `ClubMembers` SET `PayerUserID` = NULLIF(IFNULL(mypayer, 0), 0) WHERE `MemberID` = _MemberID;
    SELECT 'payer' AS _set, _MemberID AS `MemberID`, IFNULL(_GuardianID, 0) AS `PayerGuardianID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
