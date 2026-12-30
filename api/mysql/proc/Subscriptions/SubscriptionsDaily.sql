USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionsDaily`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionsDaily`(
    IN _Today DATE
)
MyProc:BEGIN
    -- The daily step `subscriptions`, its first half (task 84): an active club with no subscription yet begins its free days (SubscriptionStart), and
    -- the counts of the periods that begin today are kept (SubscriptionCountsKeep). Twice a day = once. The mails are SubscriptionRemindClaim.
    -- Set: summary { Started, Kept }.
    DECLARE mybefore, mykept INT DEFAULT 0;
    SET mybefore = (SELECT COUNT(*) FROM `ClubSubscriptions`), mykept = (SELECT COUNT(*) FROM `SubscriptionCounts`);
    CALL `SubscriptionStart`(0, _Today);
    CALL `SubscriptionCountsKeep`(0, _Today);
    SELECT 'summary' AS _set, (SELECT COUNT(*) FROM `ClubSubscriptions`) - mybefore AS `Started`, (SELECT COUNT(*) FROM `SubscriptionCounts`) - mykept AS `Kept`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
