USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchCallSend`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchCallSend`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE
)
MyProc:BEGIN
    -- THE CALL (PLAN §4.24 step 2; task 79): the players called and not told yet, and those taken off after they were told, reach their
    -- adults (the member's own account, every guardian and helper) as ONE alert each (match_called, RefID = the match) with the gathering
    -- time -- "Poziv na utakmicu: Luka Horvat, Utakmica U11 – NK Gost, sub 13.12. 10:00, okupljanje 9:15" | "Promjena sastava: Luka
    -- Horvat nije u sastavu za …" -- and as a mail where they have no app (no push token). A picker (TeamMatchWriteCheck); sent in the
    -- club's name (ClubSendCheck 'parents': 117050-style codes); 118209 nobody to tell. The squad is shown to the families from now on.
    -- Sets: alerts, mails, sent { TeamMatchID, ClubID, Called, Removed, Told }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch INT UNSIGNED DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE mystart DATETIME DEFAULT NULL;
    DECLARE mymeet SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE mywhenhr, mywhenen, mymeethr, mymeeten VARCHAR(60) DEFAULT '';
    DECLARE mycalled, myremoved INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchCallSend: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    CALL `TeamMatchWriteCheck`(_UserID, _EventID, _OccurDate, 'picker', mycode, myclub, mysport);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mymatch = IFNULL((SELECT tm.`TeamMatchID` FROM `TeamMatches` tm WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate), 0);
    SELECT COUNT(*) INTO mycalled FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called' AND tp.`ToldAt` IS NULL;
    SELECT COUNT(*) INTO myremoved FROM `TeamMatchPlayers` tp
        WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'removed' AND tp.`ToldAt` IS NOT NULL AND tp.`RemovedToldAt` IS NULL;
    IF mymatch = 0 OR mycalled + myremoved = 0 THEN
        SELECT 118209 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT e.`Title`, e.`MeetMinutes` INTO mytitle, mymeet FROM `Events` e WHERE e.`EventID` = _EventID;
    SELECT o.`StartLocal` INTO mystart FROM `tmpEventOcc` o LIMIT 1;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    SET mywhenhr = CONCAT(ELT(WEEKDAY(mystart) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ', DATE_FORMAT(mystart, '%e.%c. %H:%i'));
    SET mywhenen = CONCAT(ELT(WEEKDAY(mystart) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ', DAY(mystart), ' ',
                          ELT(MONTH(mystart), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), ' ', DATE_FORMAT(mystart, '%H:%i'));
    IF IFNULL(mymeet, 0) > 0 THEN
        SET mymeethr = CONCAT(', okupljanje ', DATE_FORMAT(mystart - INTERVAL mymeet MINUTE, '%k:%i'));
        SET mymeeten = CONCAT(', meet at ', DATE_FORMAT(mystart - INTERVAL mymeet MINUTE, '%H:%i'));
    END IF;
    -- who is told of whom
    DROP TEMPORARY TABLE IF EXISTS `tmpCallTell`;
    CREATE TEMPORARY TABLE `tmpCallTell` (
        `UserID`   int(11) UNSIGNED NOT NULL,
        `MemberID` int(11) UNSIGNED NOT NULL,
        `Kind`     varchar(8) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Player`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL,
        PRIMARY KEY (`UserID`, `MemberID`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT IGNORE INTO `tmpCallTell` (`UserID`, `MemberID`, `Kind`, `Player`)
        SELECT p.`UserID`, tp.`MemberID`, IF(tp.`Status` = 'called', 'called', 'removed'), LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101)
        FROM `TeamMatchPlayers` tp
        INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL
        WHERE tp.`TeamMatchID` = mymatch
          AND ((tp.`Status` = 'called' AND tp.`ToldAt` IS NULL) OR (tp.`Status` = 'removed' AND tp.`ToldAt` IS NOT NULL AND tp.`RemovedToldAt` IS NULL));
    INSERT IGNORE INTO `tmpCallTell` (`UserID`, `MemberID`, `Kind`, `Player`)
        SELECT g.`AdultUserID`, tp.`MemberID`, IF(tp.`Status` = 'called', 'called', 'removed'), LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101)
        FROM `TeamMatchPlayers` tp
        INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL
        WHERE tp.`TeamMatchID` = mymatch
          AND ((tp.`Status` = 'called' AND tp.`ToldAt` IS NULL) OR (tp.`Status` = 'removed' AND tp.`ToldAt` IS NOT NULL AND tp.`RemovedToldAt` IS NULL));
    DELETE t FROM `tmpCallTell` t LEFT JOIN `Users` u ON u.`UserID` = t.`UserID`
        WHERE t.`UserID` = _UserID OR u.`UserID` IS NULL OR u.`DeletedAt` IS NOT NULL OR u.`Activity` <> 1;
    START TRANSACTION;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'match_called', mymatch, LEFT(IF(u.`LangID` = 5,
            IF(t.`Kind` = 'called', CONCAT('Poziv na utakmicu: ', t.`Player`, ', ', mytitle, ', ', mywhenhr, mymeethr),
                                    CONCAT('Promjena sastava: ', t.`Player`, ' nije u sastavu za ', mytitle, ', ', mywhenhr)),
            IF(t.`Kind` = 'called', CONCAT('Called up: ', t.`Player`, ', ', mytitle, ', ', mywhenen, mymeeten),
                                    CONCAT('Squad changed: ', t.`Player`, ' is not in the squad for ', mytitle, ', ', mywhenen))), 255)
        FROM `tmpCallTell` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`;
    UPDATE `TeamMatchPlayers` SET `ToldAt` = NOW() WHERE `TeamMatchID` = mymatch AND `Status` = 'called' AND `ToldAt` IS NULL;
    UPDATE `TeamMatchPlayers` SET `RemovedToldAt` = NOW()
        WHERE `TeamMatchID` = mymatch AND `Status` = 'removed' AND `ToldAt` IS NOT NULL AND `RemovedToldAt` IS NULL;
    UPDATE `TeamMatches` SET `SquadSentAt` = IFNULL(`SquadSentAt`, NOW()), `SquadSentByUserID` = _UserID, `SquadSentByName` = myname, `UpdatedAt` = NOW()
        WHERE `TeamMatchID` = mymatch;
    COMMIT;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'match_called' AND n.`RefID` = mymatch AND n.`FromUserID` <=> _UserID;
    SELECT 'mails' AS _set, u.`UserID`, u.`Email`, u.`LangID`, LEFT(IF(u.`LangID` = 5,
            IF(t.`Kind` = 'called', CONCAT('Poziv na utakmicu: ', t.`Player`, ', ', mytitle, ', ', mywhenhr, mymeethr),
                                    CONCAT('Promjena sastava: ', t.`Player`, ' nije u sastavu za ', mytitle, ', ', mywhenhr)),
            IF(t.`Kind` = 'called', CONCAT('Called up: ', t.`Player`, ', ', mytitle, ', ', mywhenen, mymeeten),
                                    CONCAT('Squad changed: ', t.`Player`, ' is not in the squad for ', mytitle, ', ', mywhenen))), 255) AS `Message`
        FROM `tmpCallTell` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        WHERE NOT EXISTS (SELECT 1 FROM `UserDeviceTokens` d WHERE d.`UserID` = t.`UserID`);
    SELECT 'sent' AS _set, mymatch AS `TeamMatchID`, myclub AS `ClubID`, _EventID AS `EventID`, mycalled AS `Called`, myremoved AS `Removed`,
        (SELECT COUNT(DISTINCT `UserID`) FROM `tmpCallTell`) AS `Told`;
    DROP TEMPORARY TABLE IF EXISTS `tmpCallTell`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
