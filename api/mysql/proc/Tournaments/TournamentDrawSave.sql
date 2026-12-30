USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentDrawSave`;
DELIMITER $$
CREATE PROCEDURE `TournamentDrawSave`(
    IN _UserID      INT UNSIGNED,
    IN _EventID     INT UNSIGNED,
    IN _Stage       VARCHAR(10),        -- 'main' the draw (again) | 'knockout' a groups_knockout's knockout, from the groups' tables
    IN _RandomSeed  INT UNSIGNED,       -- the random part the API drew (kept: the same input gives the same draw)
    IN _Size        SMALLINT UNSIGNED,  -- the knockout's lines (the next power of two of its entries); 0 for groups only
    IN _Entries     JSON,               -- the input: [{"e": EntryID, "s": Seed or null}] in the order read
    IN _Groups      JSON,               -- a round robin's one group or the groups: [[EntryID, ...], ...]
    IN _Matches     JSON                -- the first knockout round [{"st":"knockout","r":1,"s":slot,"a":EntryID|null,"b":...,"la":"A1","lb":"B2"}]
                                        -- and every group match [{"st":"group","g":1,"r":round,"s":slot,"a":...,"b":...}]
)
MyProc:BEGIN
    -- THE DRAW IS SAVED (PLAN §4.21 step 3; task 74): srv's Ždrijeb. THE API MAKES IT (tournamentRules.ts makeDraw / makeKnockoutFromGroups:
    -- seeds at their places, the byes to the top seeds, the rest by the random seed) and this proc CHECKS IT AGAINST THE EVENT under the
    -- event's row lock: the president or the secretary (117002); 'main' once the entries are closed (the board closed them, or the
    -- deadline passed) -- AND AGAIN until the first match has a result (118142): the earlier draw stays 'replaced' with its input, its
    -- matches go and the courts they held are freed. The field fits the format (118144: a knockout 2-64, a round robin 3-8, groups of
    -- 3-8). THE MATCHES COVER EXACTLY THE ENTERED ENTRIES (118143): a knockout's first round fills Size / 2 slots, every entry once, no
    -- slot empty on both sides; a round robin and groups: every pair of a group once. 'knockout' only for groups_knockout, once, after
    -- every group match is played (118145), with GroupCount x Advance entries of the groups. The rest of a knockout is built here
    -- (TournamentKnockoutBuild: the rounds, the links, the byes on at once). The entrants' adults are told ('tournament_draw') when the
    -- tournament is published and the club may send.
    -- Codes: 117002 | 117003 | 117004 | 118035-118037 | 118130 | 118142 | 118143 | 118144 | 118145.
    -- Sets: draw { DrawID, Version, TournamentEventID, ClubID, Matches }, alerts.
    DECLARE myclub, mytournament, mylock, mydraw, mynewdraw, myentry INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode, mysend INT DEFAULT 0;
    DECLARE myformat VARCHAR(16) DEFAULT '';
    DECLARE myestatus, mytstatus VARCHAR(10) DEFAULT '';
    DECLARE mygc, myadv TINYINT UNSIGNED DEFAULT 0;
    DECLARE mydeadline DATE DEFAULT NULL;
    DECLARE myknockoutat DATETIME DEFAULT NULL;
    DECLARE myn, myrows, mygood, mydistinct, myexpect, mysize, mygroups, myversion, mycount INT DEFAULT 0;
    DECLARE myename VARCHAR(60) DEFAULT '';
    DECLARE mytname VARCHAR(80) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentDrawSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT e.`TournamentID` INTO mytournament FROM `TournamentEvents` e WHERE e.`TournamentEventID` = IFNULL(_EventID, 0);
    CALL `TournamentAccessGet`(_UserID, mytournament, myclub, mysee, mystaff, myboard, myref);
    IF myclub = 0 OR mystaff = 0 THEN
        SELECT 118130 AS exit_code; LEAVE MyProc;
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
    CALL `ClubSendCheck`(myclub, 'parents', mysend);
    SELECT e.`Format`, e.`GroupCount`, e.`Advance`, e.`EntryDeadline`, e.`Name` INTO myformat, mygc, myadv, mydeadline, myename
        FROM `TournamentEvents` e WHERE e.`TournamentEventID` = _EventID;
    SELECT t.`Name`, t.`Status` INTO mytname, mytstatus FROM `Tournaments` t WHERE t.`TournamentID` = mytournament;
    IF IFNULL(_Stage, '') NOT IN ('main', 'knockout') OR (_Stage = 'knockout' AND myformat <> 'groups_knockout')
       OR _Matches IS NULL OR JSON_TYPE(_Matches) <> 'ARRAY'
       OR (_Stage = 'main' AND (_Entries IS NULL OR JSON_TYPE(_Entries) <> 'ARRAY'))
       OR (_Stage = 'main' AND myformat <> 'knockout' AND (_Groups IS NULL OR JSON_TYPE(_Groups) <> 'ARRAY')) THEN
        SELECT 118143 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawEntries`;
    CREATE TEMPORARY TABLE `tmpDrawEntries` (`EntryID` int(11) UNSIGNED NOT NULL PRIMARY KEY, `Seed` int NULL) ENGINE=InnoDB;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawGroups`;
    CREATE TEMPORARY TABLE `tmpDrawGroups` (`EntryID` int(11) UNSIGNED NOT NULL PRIMARY KEY, `GroupNo` int NOT NULL) ENGINE=InnoDB;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawSides`;
    CREATE TEMPORARY TABLE `tmpDrawSides` (`EntryID` int(11) UNSIGNED NOT NULL, KEY (`EntryID`)) ENGINE=InnoDB;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawMatches`;
    CREATE TEMPORARY TABLE `tmpDrawMatches` (
        `Idx`     int NOT NULL PRIMARY KEY,
        `Stage`   varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `GroupNo` int NOT NULL DEFAULT 0,
        `Round`   int NOT NULL DEFAULT 0,
        `Slot`    int NOT NULL DEFAULT 0,
        `A`       int(11) UNSIGNED NULL,
        `B`       int(11) UNSIGNED NULL,
        `LA`      varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `LB`      varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT INTO `tmpDrawMatches` (`Idx`, `Stage`, `GroupNo`, `Round`, `Slot`, `A`, `B`, `LA`, `LB`)
        SELECT j.`idx`, LEFT(IFNULL(j.`st`, ''), 10), IFNULL(j.`g`, 0), IFNULL(j.`r`, 0), IFNULL(j.`s`, 0), j.`a`, j.`b`, LEFT(IFNULL(j.`la`, ''), 12), LEFT(IFNULL(j.`lb`, ''), 12)
        FROM JSON_TABLE(_Matches, '$[*]' COLUMNS (
            `idx` FOR ORDINALITY,
            `st` VARCHAR(10) PATH '$.st' NULL ON EMPTY NULL ON ERROR,
            `g` INT PATH '$.g' NULL ON EMPTY NULL ON ERROR,
            `r` INT PATH '$.r' NULL ON EMPTY NULL ON ERROR,
            `s` INT PATH '$.s' NULL ON EMPTY NULL ON ERROR,
            `a` INT UNSIGNED PATH '$.a' NULL ON EMPTY NULL ON ERROR,
            `b` INT UNSIGNED PATH '$.b' NULL ON EMPTY NULL ON ERROR,
            `la` VARCHAR(12) PATH '$.la' NULL ON EMPTY NULL ON ERROR,
            `lb` VARCHAR(12) PATH '$.lb' NULL ON EMPTY NULL ON ERROR)) j;
    -- every entry a match names (one temporary table is read once a statement)
    INSERT INTO `tmpDrawSides` (`EntryID`) SELECT m.`A` FROM `tmpDrawMatches` m WHERE m.`A` IS NOT NULL;
    INSERT INTO `tmpDrawSides` (`EntryID`) SELECT m.`B` FROM `tmpDrawMatches` m WHERE m.`B` IS NOT NULL;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT e.`TournamentEventID`, e.`Status` INTO mylock, myestatus FROM `TournamentEvents` e WHERE e.`TournamentEventID` = _EventID FOR UPDATE;
    SELECT d.`DrawID`, d.`KnockoutAt` INTO mydraw, myknockoutat FROM `TournamentDraws` d
        WHERE d.`TournamentEventID` = _EventID AND d.`Status` = 'current' ORDER BY d.`DrawID` DESC LIMIT 1;
    SELECT COUNT(*) INTO mycount FROM `TournamentMatches` m WHERE m.`DrawID` = mydraw AND m.`ResultID` IS NOT NULL;
    IF _Stage = 'main' THEN
        -- WHEN: the entries closed, and again only while no match has a result
        IF NOT (myestatus = 'closed' OR (myestatus = 'open' AND mytoday > mydeadline) OR (myestatus = 'drawn' AND mydraw > 0 AND mycount = 0)) THEN
            ROLLBACK;
            SELECT 118142 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT COUNT(*) INTO myn FROM `TournamentEntries` en WHERE en.`TournamentEventID` = _EventID AND en.`Status` = 'entered';
        IF (myformat = 'knockout' AND myn NOT BETWEEN 2 AND 64) OR (myformat = 'roundrobin' AND myn NOT BETWEEN 3 AND 8)
           OR (myformat = 'groups_knockout' AND (myn < mygc * 3 OR myn > mygc * 8)) THEN
            ROLLBACK;
            SELECT 118144 AS exit_code; LEAVE MyProc;
        END IF;
        -- the input: exactly the entered entries, each once
        INSERT IGNORE INTO `tmpDrawEntries` (`EntryID`, `Seed`)
            SELECT j.`e`, j.`s` FROM JSON_TABLE(_Entries, '$[*]' COLUMNS (`e` INT UNSIGNED PATH '$.e' NULL ON EMPTY NULL ON ERROR,
                                                                         `s` INT PATH '$.s' NULL ON EMPTY NULL ON ERROR)) j
            WHERE j.`e` IS NOT NULL;
        SELECT COUNT(*) INTO mygood FROM `tmpDrawEntries` t
            INNER JOIN `TournamentEntries` en ON en.`EntryID` = t.`EntryID` AND en.`TournamentEventID` = _EventID AND en.`Status` = 'entered';
        SELECT COUNT(*) INTO myrows FROM `tmpDrawEntries`;
        IF myrows <> JSON_LENGTH(_Entries) OR mygood <> myn OR myrows <> myn THEN
            ROLLBACK;
            SELECT 118143 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT COUNT(*) INTO myrows FROM `tmpDrawMatches`;
        IF myformat = 'knockout' THEN
            SET mysize = 2;
            WHILE mysize < myn DO
                SET mysize = mysize * 2;
            END WHILE;
            SELECT COUNT(*) INTO mygood FROM `tmpDrawMatches` m
                WHERE m.`Stage` = 'knockout' AND m.`Round` = 1 AND m.`Slot` BETWEEN 1 AND mysize DIV 2 AND (m.`A` IS NOT NULL OR m.`B` IS NOT NULL);
            SELECT COUNT(DISTINCT m.`Slot`) INTO mydistinct FROM `tmpDrawMatches` m;
            SELECT COUNT(DISTINCT x.`EntryID`), COUNT(*) INTO myexpect, mycount FROM `tmpDrawSides` x;
            SELECT COUNT(*) INTO mygroups FROM `tmpDrawSides` x INNER JOIN `tmpDrawEntries` t ON t.`EntryID` = x.`EntryID`;
            IF mygroups <> mycount THEN
                SET mycount = -1;
            END IF;
            IF IFNULL(_Size, 0) <> mysize OR myrows <> mysize DIV 2 OR mygood <> myrows OR mydistinct <> myrows OR myexpect <> myn OR mycount <> myn THEN
                ROLLBACK;
                SELECT 118143 AS exit_code; LEAVE MyProc;
            END IF;
        ELSE
            SET mygroups = IF(myformat = 'roundrobin', 1, mygc);
            INSERT IGNORE INTO `tmpDrawGroups` (`EntryID`, `GroupNo`)
                SELECT j.`e`, j.`g` FROM JSON_TABLE(_Groups, '$[*]' COLUMNS (`g` FOR ORDINALITY,
                        NESTED PATH '$[*]' COLUMNS (`e` INT UNSIGNED PATH '$' NULL ON ERROR))) j
                WHERE j.`e` IS NOT NULL;
            SELECT COUNT(*) INTO mygood FROM `tmpDrawGroups` g INNER JOIN `tmpDrawEntries` t ON t.`EntryID` = g.`EntryID`
                WHERE g.`GroupNo` BETWEEN 1 AND mygroups;
            SELECT COUNT(*) INTO mycount FROM (SELECT g.`GroupNo` FROM `tmpDrawGroups` g GROUP BY g.`GroupNo` HAVING COUNT(*) BETWEEN 3 AND 8) x;
            SELECT COUNT(*) INTO myrows FROM JSON_TABLE(_Groups, '$[*]' COLUMNS (`g` FOR ORDINALITY,
                    NESTED PATH '$[*]' COLUMNS (`e` INT UNSIGNED PATH '$' NULL ON ERROR))) j;
            IF JSON_LENGTH(_Groups) <> mygroups OR mygood <> myn OR myrows <> myn OR mycount <> mygroups THEN
                ROLLBACK;
                SELECT 118143 AS exit_code; LEAVE MyProc;
            END IF;
            SELECT COUNT(*) INTO myrows FROM `tmpDrawMatches`;
            SELECT IFNULL(SUM(x.`c` * (x.`c` - 1) DIV 2), 0) INTO myexpect FROM (SELECT COUNT(*) AS `c` FROM `tmpDrawGroups` g GROUP BY g.`GroupNo`) x;
            SELECT COUNT(*) INTO mygood FROM `tmpDrawMatches` m
                INNER JOIN `tmpDrawGroups` ga ON ga.`EntryID` = m.`A` AND ga.`GroupNo` = m.`GroupNo`
                WHERE m.`Stage` = 'group' AND m.`B` IS NOT NULL AND m.`A` <> m.`B` AND m.`Round` BETWEEN 1 AND 20 AND m.`Slot` >= 1;
            SELECT COUNT(*) INTO mygroups FROM `tmpDrawMatches` m
                INNER JOIN `tmpDrawGroups` gb ON gb.`EntryID` = m.`B` AND gb.`GroupNo` = m.`GroupNo`;
            IF mygroups <> mygood THEN
                SET mygood = -1;
            END IF;
            SELECT COUNT(DISTINCT LEAST(m.`A`, m.`B`), GREATEST(m.`A`, m.`B`)) INTO mydistinct FROM `tmpDrawMatches` m;
            SELECT COUNT(DISTINCT m.`GroupNo`, m.`Round`, m.`Slot`) INTO mycount FROM `tmpDrawMatches` m;
            IF myrows <> myexpect OR mygood <> myrows OR mydistinct <> myrows OR mycount <> myrows THEN
                ROLLBACK;
                SELECT 118143 AS exit_code; LEAVE MyProc;
            END IF;
            SET mysize = 0;
        END IF;
        -- again: the earlier draw stays as it was made, its matches go, the courts they held are free
        IF mydraw > 0 THEN
            UPDATE `CourtBlocks` b INNER JOIN `TournamentMatches` m ON m.`MatchID` = b.`TournamentMatchID`
                SET b.`RemovedAt` = UTC_TIMESTAMP(), b.`RemovedByUserID` = _UserID
                WHERE m.`DrawID` = mydraw AND b.`RemovedAt` IS NULL;
            DELETE FROM `TournamentMatches` WHERE `DrawID` = mydraw;
            UPDATE `TournamentDraws` SET `Status` = 'replaced', `ReplacedAt` = UTC_TIMESTAMP() WHERE `DrawID` = mydraw;
        END IF;
        SELECT IFNULL(MAX(d.`Version`), 0) + 1 INTO myversion FROM `TournamentDraws` d WHERE d.`TournamentEventID` = _EventID;
        INSERT INTO `TournamentDraws` (`TournamentEventID`, `ClubID`, `Version`, `Format`, `Size`, `GroupCount`, `Advance`, `RandomSeed`, `Entries`,
                `GroupEntries`, `Status`, `MadeByUserID`, `MadeByName`)
            VALUES (_EventID, myclub, myversion, myformat, mysize, IF(myformat = 'groups_knockout', mygc, IF(myformat = 'roundrobin', 1, 0)),
                IF(myformat = 'groups_knockout', myadv, 0), IFNULL(_RandomSeed, 0), _Entries,
                IF(myformat = 'knockout', NULL, _Groups), 'current', _UserID, IFNULL(mybyname, ''));
        SET mynewdraw = LAST_INSERT_ID();
        INSERT INTO `TournamentMatches` (`DrawID`, `TournamentEventID`, `TournamentID`, `ClubID`, `Stage`, `GroupNo`, `Round`, `Slot`, `Entry1ID`, `Entry2ID`,
                `Label1`, `Label2`, `Status`)
            SELECT mynewdraw, _EventID, mytournament, myclub, IF(myformat = 'knockout', 'knockout', 'group'), IF(myformat = 'knockout', 0, m.`GroupNo`),
                   m.`Round`, m.`Slot`, m.`A`, m.`B`, m.`LA`, m.`LB`, IF(myformat = 'knockout', 'waiting', 'ready')
            FROM `tmpDrawMatches` m ORDER BY m.`GroupNo`, m.`Round`, m.`Slot`;
        IF myformat = 'knockout' THEN
            CALL `TournamentKnockoutBuild`(mynewdraw, mysize);
        END IF;
        UPDATE `TournamentEvents` SET `Status` = IF(`Status` = 'finished', 'finished', 'drawn'), `WinnerEntryID` = NULL, `UpdatedByUserID` = _UserID
            WHERE `TournamentEventID` = _EventID;
        -- a final already decided by byes cannot happen (2 or more entries: a bye always meets an entry)
    ELSE
        -- THE KNOCKOUT AFTER THE GROUPS: once, after every group match
        IF myestatus <> 'drawn' OR mydraw = 0 OR myknockoutat IS NOT NULL THEN
            ROLLBACK;
            SELECT 118142 AS exit_code; LEAVE MyProc;
        END IF;
        IF EXISTS (SELECT 1 FROM `TournamentMatches` m WHERE m.`DrawID` = mydraw AND m.`Stage` = 'group' AND m.`Status` IN ('waiting', 'ready')) THEN
            ROLLBACK;
            SELECT 118145 AS exit_code; LEAVE MyProc;
        END IF;
        SET myn = mygc * myadv, mysize = 2;
        WHILE mysize < myn DO
            SET mysize = mysize * 2;
        END WHILE;
        SELECT COUNT(*) INTO myrows FROM `tmpDrawMatches`;
        SELECT COUNT(*) INTO mygood FROM `tmpDrawMatches` m
            WHERE m.`Stage` = 'knockout' AND m.`Round` = 1 AND m.`Slot` BETWEEN 1 AND mysize DIV 2 AND (m.`A` IS NOT NULL OR m.`B` IS NOT NULL);
        SELECT COUNT(DISTINCT m.`Slot`) INTO mydistinct FROM `tmpDrawMatches` m;
        SELECT COUNT(DISTINCT x.`EntryID`), COUNT(*) INTO myexpect, mycount FROM `tmpDrawSides` x;
        -- each of them played in this draw's groups
        SELECT COUNT(*) INTO mygroups FROM `tmpDrawSides` x
            WHERE EXISTS (SELECT 1 FROM `TournamentMatches` g WHERE g.`DrawID` = mydraw AND g.`Stage` = 'group' AND x.`EntryID` IN (g.`Entry1ID`, g.`Entry2ID`));
        IF mygroups <> mycount THEN
            SET mycount = -1;
        END IF;
        IF IFNULL(_Size, 0) <> mysize OR myrows <> mysize DIV 2 OR mygood <> myrows OR mydistinct <> myrows OR myexpect <> myn OR mycount <> myn THEN
            ROLLBACK;
            SELECT 118143 AS exit_code; LEAVE MyProc;
        END IF;
        INSERT INTO `TournamentMatches` (`DrawID`, `TournamentEventID`, `TournamentID`, `ClubID`, `Stage`, `GroupNo`, `Round`, `Slot`, `Entry1ID`, `Entry2ID`,
                `Label1`, `Label2`, `Status`)
            SELECT mydraw, _EventID, mytournament, myclub, 'knockout', 0, 1, m.`Slot`, m.`A`, m.`B`, m.`LA`, m.`LB`, 'waiting'
            FROM `tmpDrawMatches` m ORDER BY m.`Slot`;
        CALL `TournamentKnockoutBuild`(mydraw, mysize);
        UPDATE `TournamentDraws` SET `Size` = mysize, `KnockoutAt` = UTC_TIMESTAMP(), `KnockoutByUserID` = _UserID, `KnockoutByName` = IFNULL(mybyname, '')
            WHERE `DrawID` = mydraw;
        SET mynewdraw = mydraw;
    END IF;
    -- the entrants' adults: the draw is out
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF mysend = 0 AND mytstatus = 'published' THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpDrawTell`;
        CREATE TEMPORARY TABLE `tmpDrawTell` (`UserID` int(11) UNSIGNED NOT NULL PRIMARY KEY, `LangID` int(11) UNSIGNED NOT NULL DEFAULT 5) ENGINE=InnoDB;
        SET myentry = IFNULL((SELECT MIN(x.`e`) FROM (SELECT m.`Entry1ID` AS `e` FROM `TournamentMatches` m WHERE m.`DrawID` = mynewdraw
                                                     UNION SELECT m.`Entry2ID` FROM `TournamentMatches` m WHERE m.`DrawID` = mynewdraw) x
                              WHERE x.`e` IS NOT NULL), 0);
        WHILE myentry > 0 DO
            CALL `TournamentTellFill`(0, myentry);
            INSERT IGNORE INTO `tmpDrawTell` (`UserID`, `LangID`) SELECT t.`UserID`, t.`LangID` FROM `tmpTournamentTell` t;
            SET myentry = IFNULL((SELECT MIN(x.`e`) FROM (SELECT m.`Entry1ID` AS `e` FROM `TournamentMatches` m WHERE m.`DrawID` = mynewdraw
                                                         UNION SELECT m.`Entry2ID` FROM `TournamentMatches` m WHERE m.`DrawID` = mynewdraw) x
                                  WHERE x.`e` > myentry), 0);
        END WHILE;
        IF _Stage = 'main' THEN
            SET myhr = LEFT(CONCAT('Ždrijeb je gotov: ', myename, ' (', mytname, '). Vaš prvi meč je u Turnirima.'), 255);
            SET myen = LEFT(CONCAT('The draw is out: ', myename, ' (', mytname, '). Your first match is in Tournaments.'), 255);
        ELSE
            SET myhr = LEFT(CONCAT('Ždrijeb završnice je gotov: ', myename, ' (', mytname, ').'), 255);
            SET myen = LEFT(CONCAT('The knockout draw is out: ', myename, ' (', mytname, ').'), 255);
        END IF;
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT t.`UserID`, _UserID, 'tournament_draw', _EventID, IF(t.`LangID` = 5, myhr, myen) FROM `tmpDrawTell` t WHERE t.`UserID` <> _UserID;
        DROP TEMPORARY TABLE IF EXISTS `tmpDrawTell`;
    END IF;
    COMMIT;
    SELECT 'draw' AS _set, d.`DrawID`, d.`Version`, _EventID AS `TournamentEventID`, myclub AS `ClubID`,
           (SELECT COUNT(*) FROM `TournamentMatches` m WHERE m.`DrawID` = d.`DrawID`) AS `Matches`
        FROM `TournamentDraws` d WHERE d.`DrawID` = mynewdraw;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'tournament_draw' AND n.`RefID` = _EventID;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawEntries`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawGroups`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawMatches`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDrawSides`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
