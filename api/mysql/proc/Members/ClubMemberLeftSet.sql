USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberLeftSet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberLeftSet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _LeftDate DATE,               -- the end date; NULL = the member is back (the same row, the same number)
    IN _Reason   VARCHAR(200)
)
MyProc:BEGIN
    -- MARK A MEMBER AS LEFT -- THE ROW STAYS (PLAN §4.1 steps 2 and 7; Zakon o udrugama čl. 12: the
    -- list keeps the end date): THE PRESIDENT OR THE SECRETARY. The end date and the reason are
    -- written, every open group row is closed on that date, and the change is logged (LeftDate is
    -- a statutory field). The claim (PersonID) stays, so the guardians still see the history.
    -- With _LeftDate NULL the member is back: the end date and the reason are cleared (logged);
    -- the groups are given again by hand.
    -- Codes: 117501 no such member of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117502 a date in the future, or before the joining date.
    -- Sets: member { MemberID, ClubID, LeftDate }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myoldleft, myjoined DATE DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberLeftSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`ClubID`, m.`LeftDate`, m.`JoinedDate` INTO myclub, myoldleft, myjoined FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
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
    IF _LeftDate IS NOT NULL AND (_LeftDate > CURDATE() OR (myjoined IS NOT NULL AND _LeftDate < myjoined)) THEN
        SELECT 117502 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    IF NOT (myoldleft <=> _LeftDate) THEN
        INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
            VALUES (_MemberID, myclub, 'LeftDate', DATE_FORMAT(myoldleft, '%Y-%m-%d'), DATE_FORMAT(_LeftDate, '%Y-%m-%d'), _UserID, mybyname);
    END IF;
    UPDATE `ClubMembers` SET `LeftDate` = _LeftDate, `LeftReason` = IF(_LeftDate IS NULL, '', LEFT(TRIM(IFNULL(_Reason, '')), 200))
        WHERE `MemberID` = _MemberID;
    IF _LeftDate IS NOT NULL THEN
        UPDATE `MemberGroups` mg SET mg.`ToDate` = GREATEST(_LeftDate, mg.`FromDate`)
            WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL;
        -- task 10: a guardian's open "leave the club" request is hereby accepted; nobody is invited to a former member
        UPDATE `MemberRequests` SET `Status` = 'accepted', `DecidedByUserID` = _UserID, `DecidedByName` = mybyname, `DecidedAt` = NOW()
            WHERE `MemberID` = _MemberID AND `Kind` = 'leave' AND `Status` = 'open';
        UPDATE `MemberRequests` SET `Status` = 'withdrawn', `DecidedAt` = NOW()
            WHERE `MemberID` = _MemberID AND `Kind` = 'correction' AND `Status` = 'open';
        UPDATE `MemberInvites` SET `Status` = 'revoked' WHERE `MemberID` = _MemberID AND `Status` IN ('queued', 'sending', 'pending');
        UPDATE `ClubMembers` SET `ClaimCodeHash` = NULL, `ClaimCodeExpiresAt` = NULL WHERE `MemberID` = _MemberID;
        -- task 12: A MEMBER WHO LEAVES GETS NO NEW CHARGES -- out of every draft run at once (the
        -- issue skips them too); what was issued stays owed.
        DELETE l FROM `ChargeRunLines` l INNER JOIN `ChargeRuns` r ON r.`RunID` = l.`RunID`
            WHERE l.`MemberID` = _MemberID AND r.`Status` = 'draft';
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'member' AS _set, _MemberID AS `MemberID`, myclub AS `ClubID`, _LeftDate AS `LeftDate`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
