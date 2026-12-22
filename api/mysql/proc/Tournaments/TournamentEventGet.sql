USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentEventGet`;
DELIMITER $$
CREATE PROCEDURE `TournamentEventGet`(
    IN _UserID   INT UNSIGNED,
    IN _EventID  INT UNSIGNED
)
MyProc:BEGIN
    -- ONE EVENT (PLAN §4.21 steps 2-6; task 74): its entries, the current draw with how it was made (its random seed and input), every
    -- match round by round (a group's table is worked out from them: tournamentRules.ts groupTable), and who I may enter. WHO:
    -- TournamentAccessGet (118130 for anybody else). THE BOARD (the president, the secretary) sees every entry with its state, who
    -- entered it, the fee and a withdrawal's reason; everybody else the entered ones' names and seeds (and their own people's in any
    -- state). Eligible: for the board every member who may play (TournamentEligibleFill: adding an entry), for a member their own
    -- people and -- in doubles, while the club lets members see the members' list -- the adults who may play (the partner).
    -- Sets: my { Staff, CanEdit, Referee, CanEnter, SeeList }, event { TournamentEventID, TournamentID, TournamentName, TournamentStatus,
    --       ClubID, Name, Kind, JoinScope, BornFrom, BornTo, MaxEntries, EntryDeadline, FeeCents, Format, GroupCount, Advance, Status,
    --       WinnerEntryID, MatchMinutes, StartDate, EndDate, GroupIDs }, entries { EntryID, MemberID, Name, Guest, PartnerMemberID, PartnerName,
    --       PartnerGuest, Status, Seed, Mine (+ the board's FeeCents, ChargeID, PartnerChargeID, Source, EnteredByName, EnteredAt,
    --       PartnerAnsweredAt, WithdrawnAt, WithdrawnByName, WithdrawnReason) }, draw { DrawID, Version, Format, Size, GroupCount, Advance,
    --       RandomSeed, Entries, GroupEntries, MadeAt, MadeByName, KnockoutAt, Versions }, matches { MatchID, Stage, GroupNo, Round, Slot,
    --       Entry1ID, Entry2ID, Name1, Name2, Seed1, Seed2, Label1, Label2, NextMatchID, NextSide, Status, WinnerEntryID, PlaceID, Court,
    --       StartLocal, NotBefore, ResultID, ResultStatus, Kind, Sets, ScoreText, WinnerSide, RetiredSide, EnteredSide, ConfirmBy, MySides },
    --       eligible { MemberID, Name, Adult, Mine, Entered }.
    DECLARE myclub, mytournament, mydraw INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref, myseelist, mycanenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT e.`TournamentID` INTO mytournament FROM `TournamentEvents` e WHERE e.`TournamentEventID` = IFNULL(_EventID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118130 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`MembersSeeList` INTO myseelist FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT e.`Kind`, IF(t.`Status` = 'published' AND e.`Status` = 'open' AND e.`EntryDeadline` >= mytoday, 1, 0) INTO mykind, mycanenter
        FROM `TournamentEvents` e INNER JOIN `Tournaments` t ON t.`TournamentID` = e.`TournamentID` WHERE e.`TournamentEventID` = _EventID;
    SELECT d.`DrawID` INTO mydraw FROM `TournamentDraws` d WHERE d.`TournamentEventID` = _EventID AND d.`Status` = 'current' ORDER BY d.`DrawID` DESC LIMIT 1;
    CALL `BookingMyMembersFill`(_UserID, myclub);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    -- my people's entries of this event (two copies: a temporary table is read once a query)
    DROP TEMPORARY TABLE IF EXISTS `tmpEvMineA`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEvMineB`;
    CREATE TEMPORARY TABLE `tmpEvMineA` (`EntryID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    CREATE TEMPORARY TABLE `tmpEvMineB` (`EntryID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpEvMineA` (`EntryID`)
        SELECT en.`EntryID` FROM `TournamentEntries` en INNER JOIN `tmpBookMine` tm ON tm.`MemberID` IN (en.`MemberID`, en.`PartnerMemberID`)
        WHERE en.`TournamentEventID` = _EventID;
    INSERT IGNORE INTO `tmpEvMineB` (`EntryID`) SELECT a.`EntryID` FROM `tmpEvMineA` a;
    SELECT 'my' AS _set, mystaff AS `Staff`, myboard AS `CanEdit`, myref AS `Referee`, mycanenter AS `CanEnter`, myseelist AS `SeeList`;
    SELECT 'event' AS _set, e.`TournamentEventID`, e.`TournamentID`, t.`Name` AS `TournamentName`, t.`Status` AS `TournamentStatus`, e.`ClubID`,
           e.`Name`, e.`Kind`, e.`JoinScope`, DATE_FORMAT(e.`BornFrom`, '%Y-%m-%d') AS `BornFrom`, DATE_FORMAT(e.`BornTo`, '%Y-%m-%d') AS `BornTo`,
           e.`MaxEntries`, DATE_FORMAT(e.`EntryDeadline`, '%Y-%m-%d') AS `EntryDeadline`, e.`FeeCents`, e.`Format`, e.`GroupCount`, e.`Advance`,
           e.`Status`, e.`WinnerEntryID`, t.`MatchMinutes`, DATE_FORMAT(t.`StartDate`, '%Y-%m-%d') AS `StartDate`,
           DATE_FORMAT(t.`EndDate`, '%Y-%m-%d') AS `EndDate`,
           IFNULL((SELECT GROUP_CONCAT(g.`GroupID` ORDER BY g.`GroupID`) FROM `TournamentEventGroups` g WHERE g.`TournamentEventID` = e.`TournamentEventID`), '') AS `GroupIDs`
        FROM `TournamentEvents` e INNER JOIN `Tournaments` t ON t.`TournamentID` = e.`TournamentID`
        WHERE e.`TournamentEventID` = _EventID;
    IF myboard = 1 THEN
        SELECT 'entries' AS _set, en.`EntryID`, en.`MemberID`, en.`Name`, en.`Guest`, en.`PartnerMemberID`, en.`PartnerName`, en.`PartnerGuest`,
               en.`Status`, en.`Seed`, IF(a.`EntryID` IS NULL, 0, 1) AS `Mine`, en.`FeeCents`, en.`ChargeID`, en.`PartnerChargeID`, en.`Source`,
               en.`EnteredByName`, DATE_FORMAT(en.`EnteredAt`, '%Y-%m-%d %H:%i') AS `EnteredAt`,
               DATE_FORMAT(en.`PartnerAnsweredAt`, '%Y-%m-%d %H:%i') AS `PartnerAnsweredAt`, DATE_FORMAT(en.`WithdrawnAt`, '%Y-%m-%d %H:%i') AS `WithdrawnAt`,
               en.`WithdrawnByName`, en.`WithdrawnReason`
            FROM `TournamentEntries` en LEFT JOIN `tmpEvMineA` a ON a.`EntryID` = en.`EntryID`
            WHERE en.`TournamentEventID` = _EventID
            ORDER BY en.`Status` <> 'entered', en.`Seed` IS NULL, en.`Seed`, en.`EntryID`;
    ELSE
        SELECT 'entries' AS _set, en.`EntryID`, en.`MemberID`, en.`Name`, en.`Guest`, en.`PartnerMemberID`, en.`PartnerName`, en.`PartnerGuest`,
               en.`Status`, en.`Seed`, IF(a.`EntryID` IS NULL, 0, 1) AS `Mine`
            FROM `TournamentEntries` en LEFT JOIN `tmpEvMineA` a ON a.`EntryID` = en.`EntryID`
            WHERE en.`TournamentEventID` = _EventID AND (en.`Status` = 'entered' OR (a.`EntryID` IS NOT NULL AND en.`Status` IN ('partner', 'declined', 'withdrawn')))
            ORDER BY en.`Status` <> 'entered', en.`Seed` IS NULL, en.`Seed`, en.`EntryID`;
    END IF;
    SELECT 'draw' AS _set, d.`DrawID`, d.`Version`, d.`Format`, d.`Size`, d.`GroupCount`, d.`Advance`, d.`RandomSeed`,
           CAST(d.`Entries` AS CHAR) AS `Entries`, CAST(d.`GroupEntries` AS CHAR) AS `GroupEntries`,
           DATE_FORMAT(d.`MadeAt`, '%Y-%m-%d %H:%i') AS `MadeAt`, d.`MadeByName`, DATE_FORMAT(d.`KnockoutAt`, '%Y-%m-%d %H:%i') AS `KnockoutAt`,
           (SELECT COUNT(*) FROM `TournamentDraws` x WHERE x.`TournamentEventID` = _EventID) AS `Versions`
        FROM `TournamentDraws` d WHERE d.`DrawID` = mydraw;
    SELECT 'matches' AS _set, m.`MatchID`, m.`Stage`, m.`GroupNo`, m.`Round`, m.`Slot`, m.`Entry1ID`, m.`Entry2ID`,
           TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))) AS `Name1`,
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), ''))) AS `Name2`,
           ea.`Seed` AS `Seed1`, eb.`Seed` AS `Seed2`, m.`Label1`, m.`Label2`, m.`NextMatchID`, m.`NextSide`, m.`Status`, m.`WinnerEntryID`,
           m.`PlaceID`, IFNULL(p.`Name`, '') AS `Court`, DATE_FORMAT(m.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, m.`NotBefore`,
           m.`ResultID`, r.`Status` AS `ResultStatus`, r.`Kind`, CAST(r.`Sets` AS CHAR) AS `Sets`, IFNULL(r.`ScoreText`, '') AS `ScoreText`,
           r.`WinnerSide`, r.`RetiredSide`, r.`EnteredSide`, DATE_FORMAT(r.`ConfirmBy`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmBy`,
           IF(ma.`EntryID` IS NULL, 0, 1) + IF(mb.`EntryID` IS NULL, 0, 2) AS `MySides`
        FROM `TournamentMatches` m
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        LEFT JOIN `Places` p ON p.`PlaceID` = m.`PlaceID`
        LEFT JOIN `MatchResults` r ON r.`ResultID` = m.`ResultID`
        LEFT JOIN `tmpEvMineA` ma ON ma.`EntryID` = m.`Entry1ID`
        LEFT JOIN `tmpEvMineB` mb ON mb.`EntryID` = m.`Entry2ID`
        WHERE m.`DrawID` = mydraw
        ORDER BY m.`Stage` = 'knockout', m.`GroupNo`, m.`Round`, m.`Slot`;
    CALL `TournamentEligibleFill`(_EventID);
    -- (the entered ones, read once: a temporary table is read once a query)
    DROP TEMPORARY TABLE IF EXISTS `tmpEvEntered`;
    CREATE TEMPORARY TABLE `tmpEvEntered` (`MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpEvEntered` (`MemberID`)
        SELECT en.`MemberID` FROM `TournamentEntries` en WHERE en.`TournamentEventID` = _EventID AND en.`Status` IN ('partner', 'entered') AND en.`MemberID` IS NOT NULL;
    INSERT IGNORE INTO `tmpEvEntered` (`MemberID`)
        SELECT en.`PartnerMemberID` FROM `TournamentEntries` en WHERE en.`TournamentEventID` = _EventID AND en.`Status` IN ('partner', 'entered') AND en.`PartnerMemberID` IS NOT NULL;
    SELECT 'eligible' AS _set, el.`MemberID`, el.`Name`, el.`Adult`, IF(tm.`MemberID` IS NULL, 0, 1) AS `Mine`, IF(x.`MemberID` IS NULL, 0, 1) AS `Entered`
        FROM `tmpTournamentEligible` el
        LEFT JOIN `tmpBookMine` tm ON tm.`MemberID` = el.`MemberID`
        LEFT JOIN `tmpEvEntered` x ON x.`MemberID` = el.`MemberID`
        WHERE myboard = 1 OR tm.`MemberID` IS NOT NULL OR (mykind = 'doubles' AND myseelist = 1 AND el.`Adult` = 1)
        ORDER BY tm.`MemberID` IS NULL, el.`Name`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEvMineA`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEvMineB`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEvEntered`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
