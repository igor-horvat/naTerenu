USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementMailDone`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementMailDone`(
    IN _RecipientID INT UNSIGNED,
    IN _State       VARCHAR(8)       -- sent | failed | noEmail
)
MyProc:BEGIN
    -- The mail worker's answer for one claimed row (task 19): sent (MailedAt -- "poslano e-poštom"), failed (not retried), or
    -- noEmail (the address was gone at sending time). Only a row still 'sending' moves.
    UPDATE `ClubAnnouncementRecipients`
        SET `MailState` = IF(_State IN ('sent', 'failed', 'noEmail'), _State, 'failed'), `MailClaimedAt` = NULL,
            `MailedAt` = IF(_State = 'sent', NOW(), `MailedAt`)
        WHERE `RecipientID` = _RecipientID AND `MailState` = 'sending';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
