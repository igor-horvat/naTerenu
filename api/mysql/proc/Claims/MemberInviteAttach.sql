USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberInviteAttach`;
DELIMITER $$
CREATE PROCEDURE `MemberInviteAttach`(
    IN  _InviteID      INT UNSIGNED,
    IN  _UserID        INT UNSIGNED,
    IN  _Relation      VARCHAR(20),    -- what the person says they are ('' = what the club's record says)
    IN  _MatchPersonID INT UNSIGNED,
    OUT _MemberID      INT UNSIGNED,
    OUT _PersonID      INT UNSIGNED,
    OUT _Code          INT
)
MyProc:BEGIN
    -- Carry out one pending invitation to claim FOR A PROVEN ADDRESS (InviteAccept, InviteSignUp,
    -- MemberInviteDecide -- which check whose it is; this proc does not). 'self' -> the member is
    -- the account; anything else -> the account becomes the child's GUARDIAN and says whether it is
    -- mama, tata or skrbnik (the club's record is the default when it says one of the three).
    -- The claim is MemberClaimApply's. The invitation is spent.
    -- _Code: 0 | 117101 not pending | MemberClaimApply's. Internal: the caller's transaction.
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE myrel VARCHAR(20) DEFAULT '';
    DECLARE myby INT UNSIGNED DEFAULT 0;
    SET _MemberID = 0, _PersonID = 0, _Code = 0;
    SELECT i.`MemberID`, i.`Relation`, IFNULL(i.`InvitedByUserID`, 0) INTO mymember, myrel, myby FROM `MemberInvites` i
        WHERE i.`InviteID` = _InviteID AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW() LIMIT 1 FOR UPDATE;
    IF IFNULL(mymember, 0) = 0 THEN
        SET _Code = 117101; LEAVE MyProc;
    END IF;
    IF myrel = 'self' THEN
        CALL `MemberClaimApply`(mymember, _UserID, 'self', '', 0, myby, _PersonID, _Code);
    ELSE
        CALL `MemberClaimApply`(mymember, _UserID, 'guardian',
            IF(IFNULL(_Relation, '') IN ('mother', 'father', 'legal_guardian'), _Relation, IF(myrel IN ('mother', 'father', 'legal_guardian'), myrel, '')),
            IFNULL(_MatchPersonID, 0), myby, _PersonID, _Code);
    END IF;
    IF _Code <> 0 THEN
        LEAVE MyProc;
    END IF;
    UPDATE `MemberInvites` SET `Status` = 'accepted', `AcceptedByUserID` = _UserID, `AcceptedAt` = NOW() WHERE `InviteID` = _InviteID;
    SET _MemberID = mymember;
END $$

DELIMITER ;
