USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberRequestDecide`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberRequestDecide`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED,
    IN _Accept    TINYINT UNSIGNED,  -- 1 = accept, 0 = refuse
    IN _Reason    VARCHAR(200),      -- a refusal's reason (shown to the guardian); a leave's reason for the record
    IN _LeftDate  DATE               -- accepting a 'leave': the end date the club sets (NULL = today)
)
MyProc:BEGIN
    -- THE SECRETARY ACCEPTS OR REFUSES A GUARDIAN'S REQUEST (PLAN §4.1 steps 5-6; task 10): the
    -- president or the secretary of the request's club. Once.
    --   correction, accepted  THE FIELD CHANGES AND THE CHANGE IS LOGGED IN MemberChanges (field,
    --                         old, new, who: the one who accepted), exactly as ClubMemberSave logs
    --                         it; the Oib by its keyed hash (117503 when that OIB is another
    --                         member's); a birth date after the joining date is refused (117502)
    --   leave, accepted       the member is marked as left on the club's date, as ClubMemberLeftSet
    --                         does: the end date and reason, the open groups closed, LeftDate logged
    --   refused               nothing changes; the reason goes to the guardian
    -- The asker gets the alert member_request_decided.
    -- Codes: 117551 no such open request of a club of yours | 117002 | 117003 | 117004 | 117502 |
    --        117503 | 117010.
    -- Sets: result { RequestID, MemberID, ClubID, Kind, Field, Status }, alerts.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, myasker, mynotif INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(12) DEFAULT '';
    DECLARE myfield VARCHAR(20) DEFAULT '';
    DECLARE mynew VARCHAR(255) DEFAULT NULL;
    DECLARE myhash CHAR(64) DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myoldname, myoldsurname VARCHAR(50) DEFAULT '';
    DECLARE myoldenc VARCHAR(160) DEFAULT NULL;
    DECLARE myoldbirth, myjoined, myoldleft DATE DEFAULT NULL;
    DECLARE myleftdate DATE DEFAULT IFNULL(_LeftDate, CURDATE());
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberRequestDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT r.`ClubID`, r.`MemberID`, r.`Kind`, r.`Field`, r.`NewValue`, r.`NewHash`, IFNULL(r.`ByUserID`, 0)
        INTO myclub, mymember, mykind, myfield, mynew, myhash, myasker
        FROM `MemberRequests` r WHERE r.`RequestID` = _RequestID AND r.`Status` = 'open' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117551 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117551 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`Name`, m.`Surname`, m.`OibEnc`, m.`BirthDate`, m.`JoinedDate`, m.`LeftDate`
        INTO myoldname, myoldsurname, myoldenc, myoldbirth, myjoined, myoldleft FROM `ClubMembers` m WHERE m.`MemberID` = mymember LIMIT 1;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    IF IFNULL(_Accept, 0) = 1 THEN
        IF mykind = 'correction' AND myfield = 'BirthDate' AND (STR_TO_DATE(mynew, '%Y-%m-%d') IS NULL OR STR_TO_DATE(mynew, '%Y-%m-%d') > CURDATE()
                OR (myjoined IS NOT NULL AND STR_TO_DATE(mynew, '%Y-%m-%d') > myjoined)) THEN
            SELECT 117502 AS exit_code; LEAVE MyProc;
        END IF;
        IF mykind = 'correction' AND myfield = 'Oib' AND EXISTS (SELECT 1 FROM `ClubMembers` o
                WHERE o.`ClubID` = myclub AND o.`OibHash` = myhash AND o.`MemberID` <> mymember) THEN
            SELECT 117503 AS exit_code; LEAVE MyProc;
        END IF;
        IF mykind = 'leave' AND (myleftdate > CURDATE() OR (myjoined IS NOT NULL AND myleftdate < myjoined)) THEN
            SELECT 117502 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    IF IFNULL(_Accept, 0) = 1 AND mykind = 'correction' THEN
        IF myfield = 'Name' AND BINARY myoldname <> BINARY mynew THEN
            INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
                VALUES (mymember, myclub, 'Name', myoldname, mynew, _UserID, mybyname);
            UPDATE `ClubMembers` SET `Name` = LEFT(mynew, 50) WHERE `MemberID` = mymember;
        ELSEIF myfield = 'Surname' AND BINARY myoldsurname <> BINARY mynew THEN
            INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
                VALUES (mymember, myclub, 'Surname', myoldsurname, mynew, _UserID, mybyname);
            UPDATE `ClubMembers` SET `Surname` = LEFT(mynew, 50) WHERE `MemberID` = mymember;
        ELSEIF myfield = 'BirthDate' AND NOT (myoldbirth <=> STR_TO_DATE(mynew, '%Y-%m-%d')) THEN
            INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
                VALUES (mymember, myclub, 'BirthDate', DATE_FORMAT(myoldbirth, '%Y-%m-%d'), mynew, _UserID, mybyname);
            UPDATE `ClubMembers` SET `BirthDate` = STR_TO_DATE(mynew, '%Y-%m-%d') WHERE `MemberID` = mymember;
        ELSEIF myfield = 'Oib' THEN
            INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
                VALUES (mymember, myclub, 'Oib', myoldenc, mynew, _UserID, mybyname);
            UPDATE `ClubMembers` SET `OibEnc` = mynew, `OibHash` = myhash WHERE `MemberID` = mymember;
        END IF;
    ELSEIF IFNULL(_Accept, 0) = 1 AND mykind = 'leave' AND myoldleft IS NULL THEN
        INSERT INTO `MemberChanges` (`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`)
            VALUES (mymember, myclub, 'LeftDate', NULL, DATE_FORMAT(myleftdate, '%Y-%m-%d'), _UserID, mybyname);
        UPDATE `ClubMembers` SET `LeftDate` = myleftdate, `LeftReason` = LEFT(TRIM(IFNULL(_Reason, '')), 200) WHERE `MemberID` = mymember;
        UPDATE `MemberGroups` mg SET mg.`ToDate` = GREATEST(myleftdate, mg.`FromDate`) WHERE mg.`MemberID` = mymember AND mg.`ToDate` IS NULL;
        UPDATE `MemberInvites` SET `Status` = 'revoked' WHERE `MemberID` = mymember AND `Status` IN ('queued', 'sending', 'pending');
    END IF;
    UPDATE `MemberRequests` SET `Status` = IF(IFNULL(_Accept, 0) = 1, 'accepted', 'refused'), `DecidedByUserID` = _UserID, `DecidedByName` = mybyname,
           `DecideReason` = LEFT(TRIM(IFNULL(_Reason, '')), 200), `DecidedAt` = NOW()
        WHERE `RequestID` = _RequestID;
    IF myasker > 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT myasker, _UserID, 'member_request_decided', mymember, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 255)
            FROM `ClubMembers` m WHERE m.`MemberID` = mymember;
        SET mynotif = LAST_INSERT_ID();
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'result' AS _set, _RequestID AS `RequestID`, mymember AS `MemberID`, myclub AS `ClubID`, mykind AS `Kind`, myfield AS `Field`,
        IF(IFNULL(_Accept, 0) = 1, 'accepted', 'refused') AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
