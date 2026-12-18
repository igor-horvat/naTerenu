USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberInviteMark`;
DELIMITER $$
CREATE PROCEDURE `MemberInviteMark`(
    IN _InviteID  INT UNSIGNED,
    IN _TokenHash CHAR(64),         -- SHA-256 of the token that was just mailed
    IN _Days      INT UNSIGNED,
    IN _Ok        TINYINT UNSIGNED  -- 1 = the mail went (or was only logged, in the code profile); 0 = it failed
)
MyProc:BEGIN
    -- The worker, after one invitation's mail: SENT -> 'pending' with the token's hash and 14 days
    -- (the hash is stored only now, so no token of an unsent mail exists anywhere), and an account
    -- with that VERIFIED e-mail gets the alert member_invite ("NK Primjer vas je povezao s članom
    -- Luka H."): it confirms in the app (MemberInviteDecide). FAILED -> 'failed' (invite again).
    -- The club is asked once more (ClubSendCheck 'parents'): a club that stopped being active
    -- between the claim and the mark gets its row back in the queue.
    -- Sets: alerts (0..1).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myemail VARCHAR(100) DEFAULT '';
    DECLARE mytarget INT UNSIGNED DEFAULT 0;
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    SELECT i.`ClubID`, i.`Email` INTO myclub, myemail FROM `MemberInvites` i WHERE i.`InviteID` = _InviteID AND i.`Status` = 'sending' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Ok, 0) = 0 THEN
        UPDATE `MemberInvites` SET `Status` = 'failed', `ClaimedAt` = NULL WHERE `InviteID` = _InviteID;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        UPDATE `MemberInvites` SET `Status` = 'queued', `ClaimedAt` = NULL WHERE `InviteID` = _InviteID;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `MemberInvites` SET `Status` = 'pending', `TokenHash` = _TokenHash, `SentAt` = NOW(), `ClaimedAt` = NULL,
           `ExpiresAt` = NOW() + INTERVAL LEAST(GREATEST(IFNULL(_Days, 14), 1), 60) DAY
        WHERE `InviteID` = _InviteID;
    SELECT u.`UserID` INTO mytarget FROM `Users` u WHERE u.`Email` = myemail AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL LIMIT 1;
    IF IFNULL(mytarget, 0) > 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT mytarget, i.`InvitedByUserID`, 'member_invite', i.`InviteID`, LEFT(CONCAT(c.`ShortName`, ': ', TRIM(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', LEFT(m.`Surname`, 1), '.'))))), 255)
            FROM `MemberInvites` i INNER JOIN `Clubs` c ON c.`ClubID` = i.`ClubID` INNER JOIN `ClubMembers` m ON m.`MemberID` = i.`MemberID`
            WHERE i.`InviteID` = _InviteID;
        SET mynotif = LAST_INSERT_ID();
    END IF;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
