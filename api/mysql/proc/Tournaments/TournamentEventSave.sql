USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentEventSave`;
DELIMITER $$
CREATE PROCEDURE `TournamentEventSave`(
    IN _UserID         INT UNSIGNED,
    IN _TournamentID   INT UNSIGNED,
    IN _EventID        INT UNSIGNED,      -- 0 = a new event of the tournament
    IN _Name           VARCHAR(60),       -- "Muški singl", "Mješoviti parovi", "Juniori do 12"
    IN _Kind           VARCHAR(10),       -- 'singles' | 'doubles'
    IN _JoinScope      VARCHAR(10),       -- 'all' members | 'groups' (the members of the chosen groups)
    IN _GroupIDs       JSON,              -- [GroupID, ...] for 'groups'
    IN _BornFrom       DATE,              -- the age limit by the date of birth (NULL = none)
    IN _BornTo         DATE,
    IN _MaxEntries     TINYINT UNSIGNED,  -- the largest field, 2-64
    IN _EntryDeadline  DATE,              -- the last day a member enters (Zagreb's)
    IN _FeeCents       INT UNSIGNED,      -- the entry fee per player (kotizacija; 0 = none)
    IN _Format         VARCHAR(16),       -- 'knockout' | 'roundrobin' | 'groups_knockout'
    IN _GroupCount     TINYINT UNSIGNED,  -- groups_knockout: 2-8 groups
    IN _Advance        TINYINT UNSIGNED   -- groups_knockout: 1-2 go on from each group
)
MyProc:BEGIN
    -- AN EVENT OF A TOURNAMENT, NEW OR CHANGED (PLAN §4.21 step 1; task 74): srv's Turniri. WHO: the president or the secretary of
    -- the tournament's club (117002), then ClubWriteCheck, then the feature (118035-118037). THE VALUES (118129; tournamentRules.ts
    -- eventRefusal, the same order and limits): a name 2-60; singles or doubles; who may enter, every member or the members of 1-20
    -- chosen groups of the club, and an age limit by the date of birth (from <= to); the largest field 2-64 (a round robin 3-8, groups
    -- at most 8 a group); the entry deadline not after the tournament's last day; the fee 0-1000 EUR; groups_knockout 2-8 groups, 1-2
    -- going on, together 2-64. THE KIND does not change once somebody entered, THE FORMAT once the draw is made (118131); a cancelled or
    -- finished event does not change (118131). A fee changed later holds for new entries (an entry keeps the fee it was made with).
    -- Codes: 117002 | 117003 | 117004 | 118035-118037 | 118128 | 118129 | 118130 no such event of the tournament | 118131.
    -- Sets: event { TournamentEventID, TournamentID, ClubID, Created }.
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(60) DEFAULT TRIM(IFNULL(_Name, ''));
    DECLARE myevent INT UNSIGNED DEFAULT IFNULL(_EventID, 0);
    DECLARE myngroups, mygood INT DEFAULT 0;
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE myend DATE DEFAULT NULL;
    DECLARE myoldkind, myoldformat VARCHAR(16) DEFAULT '';
    DECLARE myoldstatus VARCHAR(10) DEFAULT NULL;
    DECLARE myoldgroups, myoldadvance TINYINT UNSIGNED DEFAULT 0;
    DECLARE mygroupcount TINYINT UNSIGNED DEFAULT IF(IFNULL(_Format, '') = 'groups_knockout', IFNULL(_GroupCount, 0), 2);
    DECLARE myadvance TINYINT UNSIGNED DEFAULT IF(IFNULL(_Format, '') = 'groups_knockout', IFNULL(_Advance, 0), 2);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentEventSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `TournamentAccessGet`(_UserID, _TournamentID, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mystaff = 0 THEN
        SELECT 118128 AS exit_code; LEAVE MyProc;
    END IF;
    IF myboard = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(myclub, 'tournaments', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT t.`EndDate` INTO myend FROM `Tournaments` t WHERE t.`TournamentID` = _TournamentID;
    IF _GroupIDs IS NOT NULL AND JSON_TYPE(_GroupIDs) <> 'ARRAY' THEN
        SELECT 118129 AS exit_code; LEAVE MyProc;
    END IF;
    SET myngroups = IF(_GroupIDs IS NULL, 0, JSON_LENGTH(_GroupIDs));
    IF CHAR_LENGTH(myname) < 2 OR CHAR_LENGTH(myname) > 60
       OR IFNULL(_Kind, '') NOT IN ('singles', 'doubles')
       OR IFNULL(_JoinScope, '') NOT IN ('all', 'groups')
       OR (_JoinScope = 'groups' AND (myngroups = 0 OR myngroups > 20))
       OR (_BornFrom IS NOT NULL AND _BornTo IS NOT NULL AND _BornTo < _BornFrom)
       OR IFNULL(_MaxEntries, 0) NOT BETWEEN 2 AND 64
       OR _EntryDeadline IS NULL OR _EntryDeadline > myend
       OR IFNULL(_FeeCents, 0) > 100000
       OR IFNULL(_Format, '') NOT IN ('knockout', 'roundrobin', 'groups_knockout')
       OR (_Format = 'roundrobin' AND _MaxEntries NOT BETWEEN 3 AND 8)
       OR (_Format = 'groups_knockout' AND (mygroupcount NOT BETWEEN 2 AND 8 OR myadvance NOT BETWEEN 1 AND 2
                                            OR mygroupcount * myadvance NOT BETWEEN 2 AND 64
                                            OR _MaxEntries < mygroupcount * 3 OR _MaxEntries > mygroupcount * 8)) THEN
        SELECT 118129 AS exit_code; LEAVE MyProc;
    END IF;
    IF _JoinScope = 'groups' THEN
        SELECT COUNT(DISTINCT g.`GroupID`) INTO mygood
            FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`gid` INT UNSIGNED PATH '$' NULL ON ERROR)) j
            INNER JOIN `ClubGroups` g ON g.`GroupID` = j.`gid` AND g.`ClubID` = myclub;
        IF mygood <> myngroups THEN
            SELECT 118129 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF myevent > 0 AND NOT EXISTS (SELECT 1 FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent AND e.`TournamentID` = _TournamentID) THEN
        SELECT 118130 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myevent = 0 THEN
        INSERT INTO `TournamentEvents` (`TournamentID`, `ClubID`, `Name`, `Kind`, `JoinScope`, `BornFrom`, `BornTo`, `MaxEntries`, `EntryDeadline`,
                `FeeCents`, `Format`, `GroupCount`, `Advance`, `Status`, `CreatedByUserID`, `UpdatedByUserID`)
            VALUES (_TournamentID, myclub, myname, _Kind, _JoinScope, _BornFrom, _BornTo, _MaxEntries, _EntryDeadline,
                IFNULL(_FeeCents, 0), _Format, mygroupcount, myadvance, 'open', _UserID, _UserID);
        SET myevent = LAST_INSERT_ID(), mycreated = 1;
    ELSE
        SELECT e.`TournamentEventID`, e.`Kind`, e.`Format`, e.`GroupCount`, e.`Advance`, e.`Status`
            INTO mylock, myoldkind, myoldformat, myoldgroups, myoldadvance, myoldstatus
            FROM `TournamentEvents` e WHERE e.`TournamentEventID` = myevent FOR UPDATE;
        IF myoldstatus IN ('finished', 'cancelled')
           OR (myoldkind <> _Kind AND EXISTS (SELECT 1 FROM `TournamentEntries` en WHERE en.`TournamentEventID` = myevent AND en.`Status` IN ('partner', 'entered')))
           OR (myoldstatus = 'drawn' AND (myoldformat <> _Format OR myoldgroups <> mygroupcount OR myoldadvance <> myadvance)) THEN
            ROLLBACK;
            SELECT 118131 AS exit_code; LEAVE MyProc;
        END IF;
        UPDATE `TournamentEvents` SET `Name` = myname, `Kind` = _Kind, `JoinScope` = _JoinScope, `BornFrom` = _BornFrom, `BornTo` = _BornTo,
                `MaxEntries` = _MaxEntries, `EntryDeadline` = _EntryDeadline, `FeeCents` = IFNULL(_FeeCents, 0), `Format` = _Format,
                `GroupCount` = mygroupcount, `Advance` = myadvance, `UpdatedByUserID` = _UserID
            WHERE `TournamentEventID` = myevent;
    END IF;
    DELETE FROM `TournamentEventGroups` WHERE `TournamentEventID` = myevent;
    IF _JoinScope = 'groups' THEN
        INSERT IGNORE INTO `TournamentEventGroups` (`TournamentEventID`, `GroupID`)
            SELECT myevent, j.`gid` FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`gid` INT UNSIGNED PATH '$' NULL ON ERROR)) j WHERE j.`gid` IS NOT NULL;
    END IF;
    COMMIT;
    SELECT 'event' AS _set, myevent AS `TournamentEventID`, _TournamentID AS `TournamentID`, myclub AS `ClubID`, mycreated AS `Created`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
