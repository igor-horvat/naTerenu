USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentGet`;
DELIMITER $$
CREATE PROCEDURE `TournamentGet`(
    IN _UserID        INT UNSIGNED,
    IN _TournamentID  INT UNSIGNED
)
MyProc:BEGIN
    -- ONE TOURNAMENT (PLAN §4.21 step 6; task 74): its events with their state and THE ORDER OF PLAY -- every match with a time, by day,
    -- court and time, with the players' names and the result (the app's day per court, srv's Raspored and its PDF). WHO: TournamentAccessGet
    -- (the club's staff; a member or a FULL guardian of one once it is published; never a helper: 118128). The feature on. The names are
    -- the club's members' only (no public route). My people's entries (mine) for the member's side.
    -- Sets: my { Staff, CanEdit, Referee }, tournament { TournamentID, ClubID, ClubName, Name, SectionID, Sport, StartDate, EndDate,
    --       MatchMinutes, Note, Status }, events { TournamentEventID, Name, Kind, JoinScope, BornFrom, BornTo, MaxEntries, EntryDeadline,
    --       FeeCents, Format, GroupCount, Advance, Status, DrawSize, Entries, Waiting, CanEnter, WinnerName, GroupIDs }, schedule { MatchID,
    --       TournamentEventID, EventName, Stage, GroupNo, Round, Slot, PlaceID, Court, StartLocal, Day, NotBefore, Status, Name1, Name2,
    --       Seed1, Seed2, Label1, Label2, ScoreText, WinnerSide, ResultStatus }, mine { EntryID, TournamentEventID, Status, MemberID, Name, PartnerName, AsPartner }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `TournamentAccessGet`(_UserID, _TournamentID, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mysee = 0 THEN
        SELECT 118128 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'my' AS _set, mystaff AS `Staff`, myboard AS `CanEdit`, myref AS `Referee`;
    SELECT 'tournament' AS _set, t.`TournamentID`, t.`ClubID`, c.`ShortName` AS `ClubName`, t.`Name`, t.`SectionID`, s.`Sport`,
           DATE_FORMAT(t.`StartDate`, '%Y-%m-%d') AS `StartDate`, DATE_FORMAT(t.`EndDate`, '%Y-%m-%d') AS `EndDate`, t.`MatchMinutes`, t.`Note`, t.`Status`
        FROM `Tournaments` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID` INNER JOIN `Sections` s ON s.`SectionID` = t.`SectionID`
        WHERE t.`TournamentID` = _TournamentID;
    SELECT 'events' AS _set, e.`TournamentEventID`, e.`Name`, e.`Kind`, e.`JoinScope`, DATE_FORMAT(e.`BornFrom`, '%Y-%m-%d') AS `BornFrom`,
           DATE_FORMAT(e.`BornTo`, '%Y-%m-%d') AS `BornTo`, e.`MaxEntries`, DATE_FORMAT(e.`EntryDeadline`, '%Y-%m-%d') AS `EntryDeadline`, e.`FeeCents`,
           e.`Format`, e.`GroupCount`, e.`Advance`, e.`Status`,
           IFNULL((SELECT d.`Size` FROM `TournamentDraws` d WHERE d.`TournamentEventID` = e.`TournamentEventID` AND d.`Status` = 'current'
                   ORDER BY d.`DrawID` DESC LIMIT 1), 0) AS `DrawSize`,
           (SELECT COUNT(*) FROM `TournamentEntries` en WHERE en.`TournamentEventID` = e.`TournamentEventID` AND en.`Status` = 'entered') AS `Entries`,
           (SELECT COUNT(*) FROM `TournamentEntries` en WHERE en.`TournamentEventID` = e.`TournamentEventID` AND en.`Status` = 'partner') AS `Waiting`,
           IF(t.`Status` = 'published' AND e.`Status` = 'open' AND e.`EntryDeadline` >= mytoday, 1, 0) AS `CanEnter`,
           IFNULL((SELECT TRIM(CONCAT(w.`Name`, IF(w.`PartnerName` <> '', CONCAT(' / ', w.`PartnerName`), '')))
                   FROM `TournamentEntries` w WHERE w.`EntryID` = e.`WinnerEntryID`), '') AS `WinnerName`,
           IFNULL((SELECT GROUP_CONCAT(g.`GroupID` ORDER BY g.`GroupID`) FROM `TournamentEventGroups` g WHERE g.`TournamentEventID` = e.`TournamentEventID`), '') AS `GroupIDs`
        FROM `TournamentEvents` e INNER JOIN `Tournaments` t ON t.`TournamentID` = e.`TournamentID`
        WHERE e.`TournamentID` = _TournamentID
        ORDER BY e.`Status` = 'cancelled', e.`TournamentEventID`;
    SELECT 'schedule' AS _set, m.`MatchID`, m.`TournamentEventID`, e.`Name` AS `EventName`, m.`Stage`, m.`GroupNo`, m.`Round`, m.`Slot`,
           m.`PlaceID`, IFNULL(p.`Name`, '') AS `Court`, DATE_FORMAT(m.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`,
           DATE_FORMAT(m.`StartLocal`, '%Y-%m-%d') AS `Day`, m.`NotBefore`, m.`Status`,
           TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))) AS `Name1`,
           TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), ''))) AS `Name2`,
           ea.`Seed` AS `Seed1`, eb.`Seed` AS `Seed2`, m.`Label1`, m.`Label2`, IFNULL(r.`ScoreText`, '') AS `ScoreText`, r.`WinnerSide`,
           r.`Status` AS `ResultStatus`
        FROM `TournamentMatches` m
        INNER JOIN `TournamentDraws` d ON d.`DrawID` = m.`DrawID` AND d.`Status` = 'current'
        INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = m.`TournamentEventID` AND e.`Status` <> 'cancelled'
        LEFT JOIN `Places` p ON p.`PlaceID` = m.`PlaceID`
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = m.`Entry1ID`
        LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = m.`Entry2ID`
        LEFT JOIN `MatchResults` r ON r.`ResultID` = m.`ResultID`
        WHERE m.`TournamentID` = _TournamentID AND m.`StartLocal` IS NOT NULL
        ORDER BY m.`StartLocal`, IFNULL(p.`Name`, ''), m.`MatchID`;
    CALL `BookingMyMembersFill`(_UserID, myclub);
    DELETE FROM `tmpBookMine` WHERE `Level` NOT IN ('own', 'full');
    SELECT 'mine' AS _set, en.`EntryID`, en.`TournamentEventID`, en.`Status`, en.`MemberID`, en.`Name`, en.`PartnerName`,
           IF(en.`MemberID` = tm.`MemberID`, 0, 1) AS `AsPartner`
        FROM `TournamentEntries` en INNER JOIN `tmpBookMine` tm ON tm.`MemberID` IN (en.`MemberID`, en.`PartnerMemberID`)
        WHERE en.`TournamentID` = _TournamentID AND en.`Status` IN ('partner', 'entered', 'declined')
        ORDER BY en.`TournamentEventID`, en.`EntryID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
