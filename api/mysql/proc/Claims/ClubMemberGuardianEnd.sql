USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberGuardianEnd`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberGuardianEnd`(
    IN _UserID     INT UNSIGNED,
    IN _MemberID   INT UNSIGNED,
    IN _GuardianID INT UNSIGNED,
    IN _Reason     VARCHAR(200)
)
MyProc:BEGIN
    -- THE SECRETARY'S ROUTE TO END A GUARDIAN'S LINK (PLAN §3.2 step 4: "a guardian cannot remove
    -- another guardian: the secretary does that on a written request, audited"; task 10): THE
    -- PRESIDENT OR THE SECRETARY of the member's club, for a GUARDIAN (level full) of THAT member's
    -- person, WITH A REASON (kept on the link: Guardians.EndReason; the API audits the action as
    -- member.guardian-end). The link ends through GuardianEnd, the one place. The person stays (the
    -- club's record points at it); with the last guardian gone the record is "not claimed" again
    -- and the club can invite anew. The adult is told (guardian_removed).
    -- Codes: 117501 | 117002 | 117003 | 117004 | 117305 no such guardian's link of this member |
    --        117549 no reason | 117010.
    -- Sets: removed { GuardianID, MemberID, ClubID, PersonID, UserID, PhotoKey }, alerts.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myadult INT UNSIGNED DEFAULT 0;
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE myerased TINYINT UNSIGNED DEFAULT 0;
    DECLARE myphoto VARCHAR(255) DEFAULT NULL;
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(200) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 200);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberGuardianEnd: ', IFNULL(@myerr, '')), 100));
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
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 117549 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`PersonID` INTO myperson FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    SELECT g.`AdultUserID` INTO myadult FROM `Guardians` g
        WHERE g.`GuardianID` = _GuardianID AND g.`ChildPersonID` = myperson AND g.`EndedAt` IS NULL AND g.`Level` = 'full' LIMIT 1;
    IF myperson IS NULL OR IFNULL(myadult, 0) = 0 THEN
        SELECT 117305 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `GuardianEnd`(_GuardianID, _UserID, myerased, myphoto);
    UPDATE `Guardians` SET `EndReason` = myreason WHERE `GuardianID` = _GuardianID;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT myadult, _UserID, 'guardian_removed', myperson, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 255)
        FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
    SET mynotif = LAST_INSERT_ID();
    COMMIT;
    SELECT 'removed' AS _set, _GuardianID AS `GuardianID`, _MemberID AS `MemberID`, myclub AS `ClubID`, myperson AS `PersonID`,
        myadult AS `UserID`, myphoto AS `PhotoKey`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
