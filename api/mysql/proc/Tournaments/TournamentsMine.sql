USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentsMine`;
DELIMITER $$
CREATE PROCEDURE `TournamentsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- "MOJE" › ☰ › TURNIRI AND POČETNA'S "MEČ DANAS" (PLAN §4.21 step 6; task 74): the published tournaments of every club where I act for
    -- a current member record (my own, or a child's as a FULL guardian -- never a helper's) and the feature 'tournaments' is on (the
    -- club active or paused); the matches of my people in the next 14 days with a time; the doubles entries waiting for my answer;
    -- the results waiting for my side's confirmation. Names only: no contact of anybody.
    -- Sets: tournaments { TournamentID, ClubID, ClubName, Name, Sport, StartDate, EndDate, Status, Events, OpenEvents, MyEntries },
    --       matches { MatchID, TournamentID, TournamentName, TournamentEventID, EventName, ClubID, ClubName, Stage, GroupNo, Round,
    --       StartLocal, Day, NotBefore, Court, Name1, Name2, Status, MySides, PersonIDs }, partner { EntryID, TournamentEventID,
    --       EventName, TournamentID, TournamentName, Name, PartnerName, PartnerMemberID }, toConfirm { MatchID, TournamentEventID,
    --       EventName, Name1, Name2, ScoreText, ConfirmBy, MySides }.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `BookingMyMembersFill`(_UserID, 0);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    DROP TEMPORARY TABLE IF EXISTS `tmpTourClubs`;
    CREATE TEMPORARY TABLE `tmpTourClubs` (`ClubID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpTourClubs` (`ClubID`) SELECT DISTINCT tm.`ClubID` FROM `tmpBookMine` tm;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    CREATE TEMPORARY TABLE `tmpFeatureClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpFeatureClubs` (`ClubID`) SELECT tc.`ClubID` FROM `tmpTourClubs` tc;
    CALL `ClubFeaturesFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpFeatureClubs`;
    DELETE tc FROM `tmpTourClubs` tc
        LEFT JOIN `tmpClubFeatures` f ON f.`ClubID` = tc.`ClubID` AND f.`Feature` = 'tournaments' AND f.`IsOn` = 1
        WHERE f.`ClubID` IS NULL;
    DELETE tc FROM `tmpTourClubs` tc INNER JOIN `Clubs` c ON c.`ClubID` = tc.`ClubID` WHERE c.`Status` NOT IN ('active', 'paused');
    -- my people's entries: one row per (entry, my member on it)
    DROP TEMPORARY TABLE IF EXISTS `tmpTourMine`;
    CREATE TEMPORARY TABLE `tmpTourMine` (
        `EntryID`  int(11) UNSIGNED NOT NULL,
        `MemberID` int(11) UNSIGNED NOT NULL,
        `PersonID` int(11) UNSIGNED NULL,
        `Partner`  tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`EntryID`, `MemberID`)
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpTourMine` (`EntryID`, `MemberID`, `PersonID`, `Partner`)
        SELECT en.`EntryID`, en.`MemberID`, m.`PersonID`, 0 FROM `TournamentEntries` en
        INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = en.`MemberID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = en.`MemberID`
        WHERE en.`Status` IN ('partner', 'entered');
    INSERT IGNORE INTO `tmpTourMine` (`EntryID`, `MemberID`, `PersonID`, `Partner`)
        SELECT en.`EntryID`, en.`PartnerMemberID`, m.`PersonID`, 1 FROM `TournamentEntries` en
        INNER JOIN `tmpBookMine` tm ON tm.`MemberID` = en.`PartnerMemberID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = en.`PartnerMemberID`
        WHERE en.`Status` IN ('partner', 'entered');
    DELETE tmn FROM `tmpTourMine` tmn INNER JOIN `TournamentEntries` en ON en.`EntryID` = tmn.`EntryID`
        LEFT JOIN `tmpTourClubs` tc ON tc.`ClubID` = en.`ClubID` WHERE tc.`ClubID` IS NULL;
    SELECT 'tournaments' AS _set, t.`TournamentID`, t.`ClubID`, c.`ShortName` AS `ClubName`, t.`Name`, s.`Sport`,
           DATE_FORMAT(t.`StartDate`, '%Y-%m-%d') AS `StartDate`, DATE_FORMAT(t.`EndDate`, '%Y-%m-%d') AS `EndDate`, t.`Status`,
           (SELECT COUNT(*) FROM `TournamentEvents` e WHERE e.`TournamentID` = t.`TournamentID` AND e.`Status` <> 'cancelled') AS `Events`,
           (SELECT COUNT(*) FROM `TournamentEvents` e WHERE e.`TournamentID` = t.`TournamentID` AND e.`Status` = 'open' AND e.`EntryDeadline` >= mytoday) AS `OpenEvents`,
           (SELECT COUNT(DISTINCT tmn.`EntryID`) FROM `tmpTourMine` tmn INNER JOIN `TournamentEntries` en ON en.`EntryID` = tmn.`EntryID`
              WHERE en.`TournamentID` = t.`TournamentID`) AS `MyEntries`
        FROM `Tournaments` t INNER JOIN `tmpTourClubs` k ON k.`ClubID` = t.`ClubID`
        INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID` INNER JOIN `Sections` s ON s.`SectionID` = t.`SectionID`
        WHERE t.`Status` IN ('published', 'finished', 'cancelled') AND t.`EndDate` >= mytoday - INTERVAL 120 DAY
        ORDER BY t.`Status` <> 'published', t.`StartDate`, t.`TournamentID`;
    SELECT 'matches' AS _set, m.`MatchID`, m.`TournamentID`, t.`Name` AS `TournamentName`, m.`TournamentEventID`, e.`Name` AS `EventName`,
           m.`ClubID`, c.`ShortName` AS `ClubName`, m.`Stage`, m.`GroupNo`, m.`Round`,
           DATE_FORMAT(m.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(m.`StartLocal`, '%Y-%m-%d') AS `Day`, m.`NotBefore`,
           IFNULL(p.`Name`, '') AS `Court`,
           TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))) AS `Name1`,
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), ''))) AS `Name2`,
           m.`Status`, x.`MySides`, x.`PersonIDs`
        FROM (SELECT mm.`MatchID`, BIT_OR(IF(tmn.`EntryID` = mm.`Entry1ID`, 1, 2)) AS `MySides`,
                     GROUP_CONCAT(DISTINCT tmn.`PersonID` ORDER BY tmn.`PersonID`) AS `PersonIDs`
              FROM `TournamentMatches` mm INNER JOIN `tmpTourMine` tmn ON tmn.`EntryID` IN (mm.`Entry1ID`, mm.`Entry2ID`)
              WHERE mm.`StartLocal` IS NOT NULL AND mm.`StartLocal` >= TIMESTAMP(mytoday) AND mm.`StartLocal` < TIMESTAMP(mytoday + INTERVAL 15 DAY)
                AND mm.`Status` IN ('waiting', 'ready')
              GROUP BY mm.`MatchID`) x
        INNER JOIN `TournamentMatches` m ON m.`MatchID` = x.`MatchID`
        INNER JOIN `Tournaments` t ON t.`TournamentID` = m.`TournamentID` AND t.`Status` = 'published'
        INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = m.`TournamentEventID` AND e.`Status` <> 'cancelled'
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
        LEFT JOIN `Places` p ON p.`PlaceID` = m.`PlaceID`
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        ORDER BY m.`StartLocal`, m.`MatchID`;
    SELECT 'partner' AS _set, en.`EntryID`, en.`TournamentEventID`, e.`Name` AS `EventName`, en.`TournamentID`, t.`Name` AS `TournamentName`,
           en.`Name`, en.`PartnerName`, en.`PartnerMemberID`
        FROM `tmpTourMine` tmn
        INNER JOIN `TournamentEntries` en ON en.`EntryID` = tmn.`EntryID` AND en.`Status` = 'partner'
        INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = en.`TournamentEventID` AND e.`Status` IN ('open', 'closed')
        INNER JOIN `Tournaments` t ON t.`TournamentID` = en.`TournamentID`
        WHERE tmn.`Partner` = 1
        ORDER BY en.`EntryID`;
    SELECT 'toConfirm' AS _set, m.`MatchID`, m.`TournamentEventID`, e.`Name` AS `EventName`,
           TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))) AS `Name1`,
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), ''))) AS `Name2`,
           r.`ScoreText`, DATE_FORMAT(r.`ConfirmBy`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmBy`, x.`MySides`
        FROM (SELECT mm.`MatchID`, BIT_OR(IF(tmn.`EntryID` = mm.`Entry1ID`, 1, 2)) AS `MySides`
              FROM `TournamentMatches` mm INNER JOIN `tmpTourMine` tmn ON tmn.`EntryID` IN (mm.`Entry1ID`, mm.`Entry2ID`)
              WHERE mm.`Status` = 'ready' AND mm.`ResultID` IS NOT NULL
              GROUP BY mm.`MatchID`) x
        INNER JOIN `TournamentMatches` m ON m.`MatchID` = x.`MatchID`
        INNER JOIN `MatchResults` r ON r.`ResultID` = m.`ResultID` AND r.`Status` = 'pending'
        INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = m.`TournamentEventID`
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        WHERE (r.`EnteredSide` = 1 AND x.`MySides` & 2) OR (r.`EnteredSide` = 2 AND x.`MySides` & 1)
        ORDER BY r.`ConfirmBy`;
    DROP TEMPORARY TABLE IF EXISTS `tmpTourMine`;
    DROP TEMPORARY TABLE IF EXISTS `tmpTourClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
