USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberInviteQueue`;
DELIMITER $$
CREATE PROCEDURE `MemberInviteQueue`(
    IN  _MemberID  INT UNSIGNED,
    IN  _Email     VARCHAR(100),
    IN  _Name      VARCHAR(100),
    IN  _Relation  VARCHAR(20),     -- mother | father | legal_guardian | other | self
    IN  _ByUserID  INT UNSIGNED,
    OUT _InviteID  INT UNSIGNED,
    OUT _Skip      VARCHAR(12)      -- '' = queued | noEmail | left | noBirthDate | under16 | adult | claimed | tied
)
MyProc:BEGIN
    -- ONE INVITATION TO CLAIM A MEMBER, QUEUED (ClubMemberInviteBatch, ClubMemberInviteOne; task
    -- 10). The one place that says who may be invited to which record:
    --   a guardian's address  not for a member of full age (they claim themself)
    --   'self'                the member's own address: ONLY FROM 16 by the record's birth date
    --                         (no birth date = not proven), and not when the record's person
    --                         already has an account
    --   tied                  a verified account with that address already acts for the member
    -- A NEW INVITATION REVOKES THE OLD ONE for the same member and address. Nothing is sent here:
    -- the row waits as 'queued' for the worker, which sends only for an ACTIVE club.
    -- Internal: the caller's transaction and access check; selects nothing.
    DECLARE myemail VARCHAR(100) DEFAULT LOWER(TRIM(IFNULL(_Email, '')));
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE mybirth, myleft DATE DEFAULT NULL;
    DECLARE myage INT DEFAULT NULL;
    DECLARE mytarget INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    SET _InviteID = 0, _Skip = '';
    SELECT m.`ClubID`, m.`PersonID`, m.`BirthDate`, m.`LeftDate` INTO myclub, myperson, mybirth, myleft
        FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF myemail = '' OR myemail NOT LIKE '%_@_%._%' THEN
        SET _Skip = 'noEmail'; LEAVE MyProc;
    END IF;
    IF myleft IS NOT NULL THEN
        SET _Skip = 'left'; LEAVE MyProc;
    END IF;
    SET myage = IF(mybirth IS NULL, NULL, TIMESTAMPDIFF(YEAR, mybirth, CURDATE()));
    IF IFNULL(_Relation, '') = 'self' THEN
        IF myage IS NULL THEN
            SET _Skip = 'noBirthDate'; LEAVE MyProc;
        END IF;
        IF myage < 16 THEN
            SET _Skip = 'under16'; LEAVE MyProc;
        END IF;
        IF myperson IS NOT NULL AND EXISTS (SELECT 1 FROM `Persons` p WHERE p.`PersonID` = myperson AND p.`UserID` IS NOT NULL) THEN
            SET _Skip = 'claimed'; LEAVE MyProc;
        END IF;
    ELSEIF myage IS NOT NULL AND myage >= 18 THEN
        SET _Skip = 'adult'; LEAVE MyProc;
    END IF;
    SELECT u.`UserID` INTO mytarget FROM `Users` u WHERE u.`Email` = myemail AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL LIMIT 1;
    IF IFNULL(mytarget, 0) > 0 AND myperson IS NOT NULL THEN
        CALL `PersonAccessCheck`(mytarget, myperson, mylevel);
        IF mylevel IN ('own', 'full') THEN
            SET _Skip = 'tied'; LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `MemberInvites` SET `Status` = 'revoked'
        WHERE `MemberID` = _MemberID AND `Email` = myemail AND `Status` IN ('queued', 'sending', 'pending');
    INSERT INTO `MemberInvites` (`ClubID`, `MemberID`, `Email`, `Name`, `Relation`, `InvitedByUserID`)
        VALUES (myclub, _MemberID, myemail, LEFT(TRIM(IFNULL(_Name, '')), 100),
                IF(IFNULL(_Relation, '') IN ('mother', 'father', 'legal_guardian', 'self'), _Relation, 'other'), NULLIF(IFNULL(_ByUserID, 0), 0));
    SET _InviteID = LAST_INSERT_ID();
END $$

DELIMITER ;
