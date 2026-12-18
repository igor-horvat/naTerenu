USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberInviteDecide`;
DELIMITER $$
CREATE PROCEDURE `MemberInviteDecide`(
    IN _UserID        INT UNSIGNED,
    IN _InviteID      INT UNSIGNED,
    IN _Accept        TINYINT UNSIGNED,   -- 1 = confirm, 0 = decline
    IN _Relation      VARCHAR(20),        -- mother | father | legal_guardian ('' = the record's)
    IN _MatchPersonID INT UNSIGNED        -- "it is the same child as mine" (0 = no)
)
MyProc:BEGIN
    -- "AN EXISTING ACCOUNT ... CONFIRMS" (PLAN §3.2 step 1; task 10): the invited account answers
    -- the club's invitation by its id, signed in. ONLY THE ACCOUNT WHOSE VERIFIED E-MAIL IS THE
    -- INVITATION'S ADDRESS: anybody else gets "not found" (117101). Declining spends it.
    -- Codes: 117101 | 117104 | MemberClaimApply's | 117010.
    -- Sets: result { InviteID, Accepted, MemberID, PersonID, ClubID }, alerts.
    DECLARE myemail VARCHAR(100) DEFAULT NULL;
    DECLARE myactivity TINYINT DEFAULT 0;
    DECLARE myinvite, myclub, mymember, myperson, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberInviteDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT LOWER(`Email`), `Activity` INTO myemail, myactivity FROM `Users` WHERE `UserID` = _UserID AND `DeletedAt` IS NULL LIMIT 1;
    IF myemail IS NULL OR IFNULL(myactivity, 0) <> 1 THEN
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n WHERE n.`UserID` = _UserID;
    START TRANSACTION;
    SELECT i.`InviteID`, i.`ClubID` INTO myinvite, myclub FROM `MemberInvites` i
        WHERE i.`InviteID` = _InviteID AND i.`Email` = myemail AND i.`Status` = 'pending' AND i.`ExpiresAt` > NOW() LIMIT 1 FOR UPDATE;
    IF IFNULL(myinvite, 0) = 0 THEN
        ROLLBACK;
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Accept, 0) = 1 THEN
        CALL `MemberInviteAttach`(myinvite, _UserID, _Relation, _MatchPersonID, mymember, myperson, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        UPDATE `MemberInvites` SET `Status` = 'declined', `AcceptedByUserID` = _UserID, `AcceptedAt` = NOW() WHERE `InviteID` = myinvite;
    END IF;
    COMMIT;
    SELECT 'result' AS _set, myinvite AS `InviteID`, IF(IFNULL(_Accept, 0) = 1, 1, 0) AS `Accepted`,
        NULLIF(mymember, 0) AS `MemberID`, NULLIF(myperson, 0) AS `PersonID`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`UserID` = _UserID AND n.`NotificationID` > mylastnotif AND n.`Type` = 'guardian_added';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
