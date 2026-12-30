USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventNotify`;
DELIMITER $$
CREATE PROCEDURE `EventNotify`(
    IN _EventID     INT UNSIGNED,
    IN _OccurDate   DATE,            -- one occurrence (by its original day), or NULL = every one in the window
    IN _From        DATE,            -- the window (Zagreb's days)
    IN _To          DATE,
    IN _ActorUserID INT UNSIGNED,    -- who changed it: not told
    IN _Kind        VARCHAR(10),     -- cancelled | changed | restored
    IN _Series      TINYINT UNSIGNED,-- 1 = "from <day>": the rest of a series
    IN _Reason      VARCHAR(200)
)
MyProc:BEGIN
    -- A CHANGED TIME OR PLACE, OR A CANCELLATION, REACHES THE GROUP AT ONCE (PLAN §4.7 step 3; task 16): ONE alert per
    -- adult (event_cancelled | event_changed, RefID = the event) -- the adults (the member's own account, every guardian,
    -- every helper) of the members on the lists of the affected occurrences STILL TO COME, and the coaches and team
    -- managers of the event's groups; never the one who made the change. The controller sends the alerts on the socket and
    -- as a push, and mails the 'mails' set: THE ADULTS WITHOUT THE APP (no push token: the web build, or a phone that never
    -- registered one). NOTHING WHILE THE CLUB MAY NOT SEND TO PARENTS (ClubSendCheck: setup, paused, closed).
    -- The text, in each adult's language (LangID 5 hr, else en), names the first affected occurrence:
    --   cancelled   "Otkazano: Trening U11, pet 14.11. 17:00 (Teren pod vodom)" | series "Otkazano od pet 14.11. 17:00: …"
    --   changed     "Promjena: Trening U11, pet 14.11. 17:30, Gradski stadion"   | series "Promjena od pet 14.11. 17:30: …"
    --   restored    "Ipak se održava: Trening U11, pet 14.11. 17:00"
    -- A TEAM MATCH (task 79): everyone called to it is told as well (TeamMatchPlayers 'called'), on the list or not any more.
    -- (calendarRules.ts whenText is the day's twin.) Called inside the caller's transaction, after its write.
    -- Selects 'alerts', 'mails', 'notice' (none when nobody is told).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myclubname VARCHAR(60) DEFAULT '';
    DECLARE myfirst, myfirstend DATETIME DEFAULT NULL;
    DECLARE myplace VARCHAR(120) DEFAULT '';
    DECLARE mywhenhr, mywhenen VARCHAR(40) DEFAULT '';
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE myreason VARCHAR(200) DEFAULT TRIM(IFNULL(_Reason, ''));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT e.`ClubID`, e.`Title`, c.`ShortName` INTO myclub, mytitle, myclubname
        FROM `Events` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID` WHERE e.`EventID` = _EventID LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF myclub = 0 OR mycode <> 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `EventOccurrencesFill`(0, _EventID, _From, _To);
    DELETE FROM `tmpEventOcc`
        WHERE `StartUtc` <= UTC_TIMESTAMP() OR (_OccurDate IS NOT NULL AND `OccurDate` <> _OccurDate)
           OR (IFNULL(_Kind, '') = 'cancelled') <> (`Cancelled` = 1);
    SELECT o.`StartLocal`, o.`EndLocal`, IFNULL(p.`Name`, o.`PlaceText`) INTO myfirst, myfirstend, myplace
        FROM `tmpEventOcc` o LEFT JOIN `Places` p ON p.`PlaceID` = o.`PlaceID`
        ORDER BY o.`StartUtc` LIMIT 1;
    IF myfirst IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `EventOccMembersFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpEventNotify`;
    CREATE TEMPORARY TABLE `tmpEventNotify` (`UserID` int(11) UNSIGNED NOT NULL, PRIMARY KEY (`UserID`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpEventNotify` (`UserID`)
        SELECT p.`UserID` FROM `tmpOccMembers` om
            INNER JOIN `ClubMembers` m ON m.`MemberID` = om.`MemberID`
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL;
    INSERT IGNORE INTO `tmpEventNotify` (`UserID`)
        SELECT g.`AdultUserID` FROM `tmpOccMembers` om
            INNER JOIN `ClubMembers` m ON m.`MemberID` = om.`MemberID`
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL;
    INSERT IGNORE INTO `tmpEventNotify` (`UserID`)
        SELECT r.`UserID` FROM `EventGroups` eg
            INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`Active` = 1
            WHERE eg.`EventID` = _EventID;
    -- task 79: everyone CALLED to the match of an affected occurrence (a player called and moved off the list since is told too)
    INSERT IGNORE INTO `tmpEventNotify` (`UserID`)
        SELECT p.`UserID` FROM `TeamMatches` tm
            INNER JOIN `TeamMatchPlayers` tp ON tp.`TeamMatchID` = tm.`TeamMatchID` AND tp.`Status` = 'called'
            INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL
            WHERE tm.`EventID` = _EventID AND tm.`OccurDate` IN (SELECT o.`OccurDate` FROM `tmpEventOcc` o);
    INSERT IGNORE INTO `tmpEventNotify` (`UserID`)
        SELECT g.`AdultUserID` FROM `TeamMatches` tm
            INNER JOIN `TeamMatchPlayers` tp ON tp.`TeamMatchID` = tm.`TeamMatchID` AND tp.`Status` = 'called'
            INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL
            WHERE tm.`EventID` = _EventID AND tm.`OccurDate` IN (SELECT o.`OccurDate` FROM `tmpEventOcc` o);
    DELETE n FROM `tmpEventNotify` n
        LEFT JOIN `Users` u ON u.`UserID` = n.`UserID`
        WHERE n.`UserID` = IFNULL(_ActorUserID, 0) OR u.`UserID` IS NULL OR u.`DeletedAt` IS NOT NULL OR u.`Activity` <> 1;
    SET mywhenhr = CONCAT(ELT(WEEKDAY(myfirst) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ', DATE_FORMAT(myfirst, '%e.%c. %H:%i'));
    SET mywhenen = CONCAT(ELT(WEEKDAY(myfirst) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ',
                          DAY(myfirst), ' ', ELT(MONTH(myfirst), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'),
                          ' ', DATE_FORMAT(myfirst, '%H:%i'));
    IF _Kind = 'cancelled' THEN
        SET myhr = IF(_Series = 1, CONCAT('Otkazano od ', mywhenhr, ': ', mytitle), CONCAT('Otkazano: ', mytitle, ', ', mywhenhr));
        SET myen = IF(_Series = 1, CONCAT('Cancelled from ', mywhenen, ': ', mytitle), CONCAT('Cancelled: ', mytitle, ', ', mywhenen));
        IF myreason <> '' THEN
            SET myhr = CONCAT(myhr, ' (', myreason, ')'), myen = CONCAT(myen, ' (', myreason, ')');
        END IF;
    ELSEIF _Kind = 'restored' THEN
        SET myhr = CONCAT('Ipak se održava: ', mytitle, ', ', mywhenhr);
        SET myen = CONCAT('On again: ', mytitle, ', ', mywhenen);
    ELSE
        SET myhr = IF(_Series = 1, CONCAT('Promjena od ', mywhenhr, ': ', mytitle), CONCAT('Promjena: ', mytitle, ', ', mywhenhr));
        SET myen = IF(_Series = 1, CONCAT('Changed from ', mywhenen, ': ', mytitle), CONCAT('Changed: ', mytitle, ', ', mywhenen));
        IF myplace <> '' THEN
            SET myhr = CONCAT(myhr, ', ', myplace), myen = CONCAT(myen, ', ', myplace);
        END IF;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT n.`UserID`, _ActorUserID, IF(_Kind = 'cancelled', 'event_cancelled', 'event_changed'), _EventID,
               LEFT(IF(u.`LangID` = 5, myhr, myen), 255)
        FROM `tmpEventNotify` n INNER JOIN `Users` u ON u.`UserID` = n.`UserID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` IN ('event_cancelled', 'event_changed') AND n.`RefID` = _EventID
          AND n.`FromUserID` <=> _ActorUserID;
    SELECT 'mails' AS _set, u.`UserID`, u.`Email`, u.`LangID`, LEFT(IF(u.`LangID` = 5, myhr, myen), 255) AS `Message`
        FROM `tmpEventNotify` n INNER JOIN `Users` u ON u.`UserID` = n.`UserID`
        WHERE NOT EXISTS (SELECT 1 FROM `UserDeviceTokens` t WHERE t.`UserID` = n.`UserID`);
    SELECT 'notice' AS _set, _EventID AS `EventID`, myclub AS `ClubID`, myclubname AS `ClubName`, IFNULL(_Kind, '') AS `Kind`,
        IFNULL(_Series, 0) AS `Series`, mytitle AS `Title`, DATE_FORMAT(myfirst, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(myfirstend, '%Y-%m-%d %H:%i') AS `EndLocal`, myplace AS `Place`, myreason AS `Reason`,
        (SELECT COUNT(*) FROM `tmpEventNotify`) AS `Told`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEventNotify`;
END $$

DELIMITER ;
