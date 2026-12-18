USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberInviteOne`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberInviteOne`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Email    VARCHAR(100),
    IN _Name     VARCHAR(100),
    IN _Relation VARCHAR(20)        -- mother | father | legal_guardian | other | self
)
MyProc:BEGIN
    -- ONE INVITATION FROM A MEMBER'S PAGE (PLAN §3.2 steps 4 and 5; task 10): the president or the
    -- secretary invites THE SECOND PARENT to the same member (a full link to the same person), an
    -- address the record did not have, or -- Relation 'self' -- the member's OWN e-mail: an adult
    -- member, or A CHILD'S OWN ACCOUNT FROM 16. Queued, as the batch's; the same rules
    -- (MemberInviteQueue). In setup it is prepared and not sent.
    -- Codes: 117501 | 117002 | 117003 | 117004 | 117104 no e-mail | 117311 | 117541 left |
    --        117553 under 16 or no birth date | 117544 of full age | 117543 has an account |
    --        117546 already tied | 117010.
    -- Sets: result { InviteID, MemberID, ClubID, Prepared }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myinvite INT UNSIGNED DEFAULT 0;
    DECLARE myskip VARCHAR(12) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberInviteOne: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`ClubID` INTO myclub FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Relation, '') NOT IN ('mother', 'father', 'legal_guardian', 'other', 'self') THEN
        SELECT 117311 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `MemberInviteQueue`(_MemberID, _Email, _Name, _Relation, _UserID, myinvite, myskip);
    IF myskip <> '' THEN
        ROLLBACK;
        SELECT CASE myskip WHEN 'noEmail' THEN 117104 WHEN 'left' THEN 117541 WHEN 'noBirthDate' THEN 117553 WHEN 'under16' THEN 117553
                           WHEN 'adult' THEN 117544 WHEN 'claimed' THEN 117543 ELSE 117546 END AS exit_code;
        LEAVE MyProc;
    END IF;
    COMMIT;
    SELECT 'result' AS _set, myinvite AS `InviteID`, _MemberID AS `MemberID`, myclub AS `ClubID`, IF(mystatus = 'active', 0, 1) AS `Prepared`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
