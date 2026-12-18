USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberInvitesClaim`;
DELIMITER $$
CREATE PROCEDURE `MemberInvitesClaim`(
    IN _Limit INT UNSIGNED     -- at most this many (the worker's mails per run)
)
MyProc:BEGIN
    -- THE WORKER'S NEXT INVITATIONS (MemberInviteWorker, a minute job; iZgrada's
    -- InviteBatchItemsClaim): the oldest QUEUED rows OF ACTIVE CLUBS, marked 'sending' so the next
    -- run does not take them again. A club in setup (requested, paused, closed) is skipped BY THE
    -- JOIN: its batch stays prepared -- "nothing is sent to parents while the club is in setup"
    -- (PLAN §3.1 steps 10-11, §4.0) -- and goes out by itself once the club is active. A row
    -- 'sending' for 10 minutes (the API stopped half-way) goes back to the queue; a queued row of
    -- a member who left meanwhile is revoked. No caller: the worker.
    -- Sets: items [{ InviteID, ClubID, ClubName, MemberName ('Luka H.'), Email, Name, Relation,
    --       HasAccount, LangID, InviterName }].
    DECLARE mylimit INT UNSIGNED DEFAULT LEAST(GREATEST(IFNULL(_Limit, 20), 1), 200);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpMemberInviteClaim`;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberInvitesClaim: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    DROP TEMPORARY TABLE IF EXISTS `tmpMemberInviteClaim`;
    CREATE TEMPORARY TABLE `tmpMemberInviteClaim` (`InviteID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    START TRANSACTION;
    UPDATE `MemberInvites` SET `Status` = 'queued', `ClaimedAt` = NULL
        WHERE `Status` = 'sending' AND `ClaimedAt` < NOW() - INTERVAL 10 MINUTE;
    UPDATE `MemberInvites` i INNER JOIN `ClubMembers` m ON m.`MemberID` = i.`MemberID`
        SET i.`Status` = 'revoked' WHERE i.`Status` = 'queued' AND m.`LeftDate` IS NOT NULL;
    INSERT INTO `tmpMemberInviteClaim` (`InviteID`)
        SELECT i.`InviteID` FROM `MemberInvites` i INNER JOIN `Clubs` c ON c.`ClubID` = i.`ClubID` AND c.`Status` = 'active'
        WHERE i.`Status` = 'queued' ORDER BY i.`InviteID` LIMIT mylimit;
    UPDATE `MemberInvites` i INNER JOIN `tmpMemberInviteClaim` t ON t.`InviteID` = i.`InviteID`
        SET i.`Status` = 'sending', i.`ClaimedAt` = NOW();
    COMMIT;
    SELECT 'items' AS _set, i.`InviteID`, i.`ClubID`, c.`ShortName` AS `ClubName`, TRIM(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', LEFT(m.`Surname`, 1), '.')))) AS `MemberName`, i.`Email`, i.`Name`, i.`Relation`,
        IF(u.`UserID` IS NULL, 0, 1) AS `HasAccount`,
        IFNULL(u.`LangID`, IFNULL((SELECT b.`LangID` FROM `Users` b WHERE b.`UserID` = i.`InvitedByUserID`), 5)) AS `LangID`,
        IFNULL((SELECT TRIM(CONCAT(b.`Name`, ' ', b.`Surname`)) FROM `Users` b WHERE b.`UserID` = i.`InvitedByUserID`), '') AS `InviterName`
        FROM `tmpMemberInviteClaim` t
        INNER JOIN `MemberInvites` i ON i.`InviteID` = t.`InviteID`
        INNER JOIN `Clubs` c ON c.`ClubID` = i.`ClubID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = i.`MemberID`
        LEFT JOIN `Users` u ON u.`Email` = i.`Email` AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL
        ORDER BY i.`InviteID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMemberInviteClaim`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
