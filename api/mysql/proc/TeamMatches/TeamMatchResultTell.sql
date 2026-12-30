USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchResultTell`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchResultTell`(
    IN _TeamMatchID INT UNSIGNED,
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 79): A FINISHED MATCH'S RESULT, ONCE (FinishedToldAt): one alert (match_result, RefID = the match) to the adults of the
    -- squad's players -- "Rezultat: NK Primjer U11 – NK Gost 3:1" in the venue's order -- never the one who finished it, nothing while the
    -- club may not send to parents (ClubSendCheck). Called inside the caller's transaction. Selects 'alerts' (none when nobody is told).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myus, mythem VARCHAR(150) DEFAULT '';
    DECLARE myvenue VARCHAR(8) DEFAULT 'home';
    DECLARE myour, mytheir SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE mylinehr, mylineen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT tm.`ClubID`, tm.`Venue`, tm.`OurScore`, tm.`TheirScore`, tm.`ScoreText`, e.`Opponent`,
        TRIM(CONCAT(c.`ShortName`, ' ', IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ' + ') FROM `EventGroups` eg
            INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID` WHERE eg.`EventID` = e.`EventID`), '')))
        INTO myclub, myvenue, myour, mytheir, mytext, mythem, myus
        FROM `TeamMatches` tm INNER JOIN `Events` e ON e.`EventID` = tm.`EventID` INNER JOIN `Clubs` c ON c.`ClubID` = tm.`ClubID`
        WHERE tm.`TeamMatchID` = _TeamMatchID AND tm.`Status` = 'finished' AND tm.`FinishedToldAt` IS NULL;
    IF IFNULL(myclub, 0) = 0 OR myour IS NULL OR mytheir IS NULL THEN
        LEAVE MyProc;
    END IF;
    UPDATE `TeamMatches` SET `FinishedToldAt` = NOW() WHERE `TeamMatchID` = _TeamMatchID;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        LEAVE MyProc;
    END IF;
    SET mylinehr = IF(myvenue = 'away', CONCAT(IF(mythem = '', 'Protivnik', mythem), ' – ', myus, ' ', mytheir, ':', myour),
                                         CONCAT(myus, ' – ', IF(mythem = '', 'Protivnik', mythem), ' ', myour, ':', mytheir));
    SET mylineen = IF(myvenue = 'away', CONCAT(IF(mythem = '', 'Opponent', mythem), ' – ', myus, ' ', mytheir, ':', myour),
                                         CONCAT(myus, ' – ', IF(mythem = '', 'Opponent', mythem), ' ', myour, ':', mytheir));
    IF mytext <> '' THEN
        SET mylinehr = CONCAT(mylinehr, ' (', mytext, ')'), mylineen = CONCAT(mylineen, ' (', mytext, ')');
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpResultTell`;
    CREATE TEMPORARY TABLE `tmpResultTell` (`UserID` int(11) UNSIGNED NOT NULL, PRIMARY KEY (`UserID`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpResultTell` (`UserID`)
        SELECT p.`UserID` FROM `TeamMatchPlayers` tp
            INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
            INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` IS NOT NULL
            WHERE tp.`TeamMatchID` = _TeamMatchID AND tp.`Status` = 'called';
    INSERT IGNORE INTO `tmpResultTell` (`UserID`)
        SELECT g.`AdultUserID` FROM `TeamMatchPlayers` tp
            INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID`
            INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL
            WHERE tp.`TeamMatchID` = _TeamMatchID AND tp.`Status` = 'called';
    DELETE t FROM `tmpResultTell` t LEFT JOIN `Users` u ON u.`UserID` = t.`UserID`
        WHERE t.`UserID` = IFNULL(_ActorUserID, 0) OR u.`UserID` IS NULL OR u.`DeletedAt` IS NOT NULL OR u.`Activity` <> 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _ActorUserID, 'match_result', _TeamMatchID, LEFT(IF(u.`LangID` = 5, CONCAT('Rezultat: ', mylinehr), CONCAT('Result: ', mylineen)), 255)
        FROM `tmpResultTell` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'match_result' AND n.`RefID` = _TeamMatchID AND n.`FromUserID` <=> _ActorUserID;
    DROP TEMPORARY TABLE IF EXISTS `tmpResultTell`;
END $$

DELIMITER ;
