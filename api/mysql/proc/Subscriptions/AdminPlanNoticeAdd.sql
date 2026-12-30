USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminPlanNoticeAdd`;
DELIMITER $$
CREATE PROCEDURE `AdminPlanNoticeAdd`(
    IN _AdminUserID INT UNSIGNED,
    IN _Today       DATE,
    IN _ClubIDs     JSON,           -- [3, 5]; NULL or [] = every club that would lose something that day
    IN _FromDay     DATE,           -- from when what is outside its plan is read-only
    IN _ToldOn      DATE,           -- the day the club was told (How other); a mail is always today
    IN _How         VARCHAR(5),     -- mail | other
    IN _Note        VARCHAR(300)
)
MyProc:BEGIN
    -- CLUBS ARE TOLD THAT THE SWITCH IS COMING (task 84, PLAN §4.29; audited 'subscription.notice'): at least 30 days before _FromDay. mail = the API
    -- mails the president and the treasurer now (the set people), other = our staff told them another way on _ToldOn. Once per club and day:
    -- a club told about that day already gets no second mail. Only clubs that would lose something (PlanLossFill).
    -- Codes: 115203 | 117407 the days (told not in the future, _FromDay at least 30 days after it) | 117010 rolled back.
    -- Sets: notices [{ NoticeID, ClubID, ClubName, FromDay, LosesUprava, LosesCourts }], people [{ NoticeID, Email, LangID }] (mail only).
    DECLARE mycode INT DEFAULT 0;
    DECLARE mytold DATE DEFAULT IF(_How = 'mail', _Today, _ToldOn);
    DECLARE mylast INT UNSIGNED DEFAULT IFNULL((SELECT MAX(x.`NoticeID`) FROM `SubscriptionNotices` x), 0);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminPlanNoticeAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode = 0 AND (IFNULL(_How, '') NOT IN ('mail', 'other') OR mytold IS NULL OR mytold > _Today OR mytold < '2026-01-01' OR _FromDay IS NULL
        OR _FromDay < mytold + INTERVAL 30 DAY OR _FromDay > _Today + INTERVAL 1 YEAR) THEN
        SET mycode = 117407;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `PlanLossFill`(GREATEST(_FromDay, _Today));
    START TRANSACTION;
    INSERT IGNORE INTO `SubscriptionNotices` (`ClubID`, `Kind`, `AboutDay`, `ToldOn`, `How`, `Mails`, `Note`, `At`, `ByUserID`)
        SELECT t.`ClubID`, 'switch', _FromDay, mytold, _How, 0, LEFT(TRIM(IFNULL(_Note, '')), 300), NOW(), _AdminUserID
        FROM `tmpPlanLoss` t
        WHERE _ClubIDs IS NULL OR JSON_LENGTH(_ClubIDs) = 0 OR JSON_CONTAINS(_ClubIDs, CAST(t.`ClubID` AS JSON))
        ORDER BY t.`ClubID`;
    COMMIT;
    SELECT 'notices' AS _set, x.`NoticeID`, x.`ClubID`, c.`ShortName` AS `ClubName`, DATE_FORMAT(x.`AboutDay`, '%Y-%m-%d') AS `FromDay`, t.`LosesUprava`, t.`LosesCourts`
        FROM `SubscriptionNotices` x
        INNER JOIN `Clubs` c ON c.`ClubID` = x.`ClubID`
        INNER JOIN `tmpPlanLoss` t ON t.`ClubID` = x.`ClubID`
        WHERE x.`NoticeID` > mylast AND x.`Kind` = 'switch' AND x.`ByUserID` = _AdminUserID AND x.`AboutDay` = _FromDay ORDER BY x.`NoticeID`;
    SELECT DISTINCT 'people' AS _set, x.`NoticeID`, u.`Email`, IFNULL(s.`LangID`, u.`LangID`) AS `LangID`
        FROM `SubscriptionNotices` x
        INNER JOIN `ClubRoles` r ON r.`ClubID` = x.`ClubID` AND r.`Active` = 1 AND r.`Role` IN ('president', 'treasurer')
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL AND u.`Email` <> ''
        LEFT JOIN `UserSettings` s ON s.`UserID` = u.`UserID`
        WHERE x.`NoticeID` > mylast AND x.`Kind` = 'switch' AND x.`How` = 'mail' AND x.`ByUserID` = _AdminUserID AND x.`AboutDay` = _FromDay
        ORDER BY x.`NoticeID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpPlanLoss`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
