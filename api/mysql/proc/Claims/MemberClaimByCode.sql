USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberClaimByCode`;
DELIMITER $$
CREATE PROCEDURE `MemberClaimByCode`(
    IN _UserID        INT UNSIGNED,
    IN _Hash          CHAR(64),
    IN _As            VARCHAR(10),      -- 'guardian' | 'self'
    IN _Relation      VARCHAR(20),      -- guardian: mother | father | legal_guardian
    IN _MatchPersonID INT UNSIGNED      -- "it is the same child as mine" (0 = a new person)
)
MyProc:BEGIN
    -- THE CLAIM BY CODE (PLAN §3.2 steps 2-3; task 10): the signed-in account confirms. The claim is
    -- MemberClaimApply's (the four cases); then THE CODE IS DEAD -- cleared in the same
    -- transaction, so a second use finds nothing (117548). The secretary can print a new letter.
    -- Codes: 117104 | 117548 wrong, used or expired | MemberClaimApply's | 117010.
    -- Sets: result { MemberID, PersonID, ClubID, ClubName }, alerts.
    DECLARE mymember, myclub, myperson, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberClaimByCode: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = _UserID AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL) THEN
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n WHERE n.`UserID` = _UserID;
    START TRANSACTION;
    SELECT m.`MemberID`, m.`ClubID` INTO mymember, myclub FROM `ClubMembers` m
        WHERE IFNULL(_Hash, '') <> '' AND m.`ClaimCodeHash` = _Hash AND m.`ClaimCodeExpiresAt` > NOW() LIMIT 1 FOR UPDATE;
    IF IFNULL(mymember, 0) = 0 THEN
        ROLLBACK;
        SELECT 117548 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberClaimApply`(mymember, _UserID, IF(IFNULL(_As, '') = 'self', 'self', 'guardian'), _Relation, IFNULL(_MatchPersonID, 0), 0, myperson, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `ClubMembers` SET `ClaimCodeHash` = NULL, `ClaimCodeExpiresAt` = NULL WHERE `MemberID` = mymember;
    COMMIT;
    SELECT 'result' AS _set, mymember AS `MemberID`, myperson AS `PersonID`, myclub AS `ClubID`,
        (SELECT c.`ShortName` FROM `Clubs` c WHERE c.`ClubID` = myclub) AS `ClubName`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`UserID` = _UserID AND n.`NotificationID` > mylastnotif AND n.`Type` = 'guardian_added';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
