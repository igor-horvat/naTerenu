USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionRemindClaim`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionRemindClaim`(
    IN _ClubID INT UNSIGNED,   -- one club (a spec); 0 = every one (the daily step)
    IN _Today  DATE
)
MyProc:BEGIN
    -- ONE MAIL BEFORE AND ONE AFTER THE LAST COVERED DAY (task 84, PLAN §4.29; the daily step `subscriptions`), to THE PRESIDENT AND THE TREASURER alone,
    -- of an ACTIVE club: before = within subscription_remind_before_days, after = when subscription_remind_after_days have passed (0 = that mail is
    -- off). Each once per last covered day (UX_SubscriptionNotices_Once). NONE WHILE beta_all_free IS ON: nobody loses anything then. A club
    -- on the free plan gets the `after` mail only within 30 days, so turning the switch off years later mails nobody about an old trial.
    -- BY E-MAIL ONLY: no Notifications row and no push, because the phone shows those and the phone app never mentions this.
    -- The rows are written before the mails go; SubscriptionNoticeDone says how many went.
    -- Sets: notices [{ NoticeID, ClubID, ClubName, Kind, Covered, Due, PlanID, Courts, Period, CoveredUntil, OpenUntil, NextFrom, NextUntil, AmountCents }],
    -- people [{ NoticeID, Email, LangID }]. Codes: 117010 rolled back.
    DECLARE mybefore INT DEFAULT IFNULL((SELECT CAST(c.`ConfigValue` AS UNSIGNED) FROM `AppConfig` c WHERE c.`ConfigKey` = 'subscription_remind_before_days'), 0);
    DECLARE myafter INT DEFAULT IFNULL((SELECT CAST(c.`ConfigValue` AS UNSIGNED) FROM `AppConfig` c WHERE c.`ConfigKey` = 'subscription_remind_after_days'), 0);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('SubscriptionRemindClaim: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `SubscriptionFill`(_ClubID, _Today);
    CALL `SubscriptionPeriodsFill`(1, NULL, _Today);
    START TRANSACTION;
    INSERT IGNORE INTO `SubscriptionNotices` (`ClubID`, `Kind`, `AboutDay`, `ToldOn`, `How`, `Mails`, `At`)
        SELECT t.`ClubID`, IF(t.`State` = 'soon', 'before', 'after'), t.`CoveredUntil`, _Today, 'mail', 0, NOW()
        FROM `tmpSubscription` t
        INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID` AND c.`Status` = 'active'
        WHERE t.`Beta` = 0
          AND ((t.`State` = 'soon' AND mybefore > 0)
               OR (t.`State` IN ('late', 'core') AND myafter > 0 AND DATEDIFF(_Today, t.`CoveredUntil`) >= myafter
                   AND (t.`State` = 'late' OR DATEDIFF(_Today, t.`CoveredUntil`) <= 30)));
    COMMIT;
    SELECT 'notices' AS _set, x.`NoticeID`, x.`ClubID`, c.`ShortName` AS `ClubName`, x.`Kind`, t.`Covered`, t.`Due`, t.`PlanID`, t.`Courts`, t.`Period`,
           DATE_FORMAT(t.`CoveredUntil`, '%Y-%m-%d') AS `CoveredUntil`, DATE_FORMAT(t.`OpenUntil`, '%Y-%m-%d') AS `OpenUntil`,
           DATE_FORMAT(n.`PeriodFrom`, '%Y-%m-%d') AS `NextFrom`, DATE_FORMAT(n.`PeriodUntil`, '%Y-%m-%d') AS `NextUntil`, IFNULL(n.`AmountCents`, 0) AS `AmountCents`
        FROM `SubscriptionNotices` x
        INNER JOIN `tmpSubscription` t ON t.`ClubID` = x.`ClubID` AND t.`CoveredUntil` = x.`AboutDay`
        INNER JOIN `Clubs` c ON c.`ClubID` = x.`ClubID`
        LEFT JOIN `tmpPeriods` n ON n.`ClubID` = x.`ClubID` AND n.`N` = 1
        WHERE x.`Mails` = 0 AND x.`ToldOn` = _Today AND x.`Kind` = IF(t.`State` = 'soon', 'before', 'after')
        ORDER BY x.`NoticeID`;
    SELECT DISTINCT 'people' AS _set, x.`NoticeID`, u.`Email`, IFNULL(s.`LangID`, u.`LangID`) AS `LangID`
        FROM `SubscriptionNotices` x
        INNER JOIN `tmpSubscription` t ON t.`ClubID` = x.`ClubID` AND t.`CoveredUntil` = x.`AboutDay`
        INNER JOIN `ClubRoles` r ON r.`ClubID` = x.`ClubID` AND r.`Active` = 1 AND r.`Role` IN ('president', 'treasurer')
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL AND u.`Email` <> ''
        LEFT JOIN `UserSettings` s ON s.`UserID` = u.`UserID`
        WHERE x.`Mails` = 0 AND x.`ToldOn` = _Today AND x.`Kind` = IF(t.`State` = 'soon', 'before', 'after')
        ORDER BY x.`NoticeID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
