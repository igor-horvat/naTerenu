USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionNoticeDone`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionNoticeDone`(
    IN _NoticeID INT UNSIGNED,
    IN _Mails    SMALLINT UNSIGNED
)
MyProc:BEGIN
    -- How many mails of a notice went out (task 84). None = the notice is taken back, so the club does not count as told and the next daily round
    -- (or the next click) tries again. The API's own; selects only the code.
    IF IFNULL(_Mails, 0) = 0 THEN
        DELETE FROM `SubscriptionNotices` WHERE `NoticeID` = _NoticeID AND `How` = 'mail' AND `Mails` = 0;
    ELSE
        UPDATE `SubscriptionNotices` SET `Mails` = _Mails WHERE `NoticeID` = _NoticeID;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
