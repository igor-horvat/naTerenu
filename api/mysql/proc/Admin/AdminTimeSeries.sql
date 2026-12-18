USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminTimeSeries`;
DELIMITER $$
CREATE PROCEDURE `AdminTimeSeries`(
    IN _ActorUserID INT UNSIGNED,
    IN _Days        INT UNSIGNED        -- window, clamped 7..730 by the API
)
MyProc:BEGIN
    -- ADMIN ONLY. Daily counts for the dashboard's charts (busLine's AdminTimeSeries).
    -- The counters answer "how many now"; this answers "more or fewer than last month".
    --
    -- SPARSE: a day with nothing is absent; the console fills the zeros. Day is a
    -- 'YYYY-MM-DD' STRING on purpose -- a DATE would leave the server as an instant and
    -- a browser east of UTC would read the day before.
    --
    -- Series: signups (Users.CreatedAt), logins (UserLogins), alerts (Notifications),
    -- clubs (Clubs.CreatedAt), roles (club roles given, ClubRoles.CreatedAt), children
    -- (persons without an account, Persons.CreatedAt).
    -- Exit 115203 not an admin.

    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myfrom DATETIME;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    SET myfrom = CURDATE() - INTERVAL (LEAST(GREATEST(IFNULL(_Days, 30), 7), 730) - 1) DAY;

    SELECT 'series' AS _set, s.Series, s.Day, s.N FROM (
        SELECT 'signups' AS Series, DATE_FORMAT(`CreatedAt`, '%Y-%m-%d') AS Day, COUNT(*) AS N
            FROM Users WHERE `CreatedAt` >= myfrom GROUP BY Day
        UNION ALL
        SELECT 'logins', DATE_FORMAT(`DateLC`, '%Y-%m-%d'), COUNT(*)
            FROM UserLogins WHERE `DateLC` >= myfrom GROUP BY 2
        UNION ALL
        SELECT 'alerts', DATE_FORMAT(`DateLC`, '%Y-%m-%d'), COUNT(*)
            FROM Notifications WHERE `DateLC` >= myfrom GROUP BY 2
        UNION ALL
        SELECT 'clubs', DATE_FORMAT(`CreatedAt`, '%Y-%m-%d'), COUNT(*)
            FROM Clubs WHERE `CreatedAt` >= myfrom GROUP BY 2
        UNION ALL
        SELECT 'roles', DATE_FORMAT(`CreatedAt`, '%Y-%m-%d'), COUNT(*)
            FROM ClubRoles WHERE `CreatedAt` >= myfrom GROUP BY 2
        UNION ALL
        SELECT 'children', DATE_FORMAT(`CreatedAt`, '%Y-%m-%d'), COUNT(*)
            FROM Persons WHERE `CreatedAt` >= myfrom AND `UserID` IS NULL GROUP BY 2
    ) s
    ORDER BY s.Series, s.Day;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
