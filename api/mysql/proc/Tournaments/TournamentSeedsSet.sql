USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentSeedsSet`;
DELIMITER $$
CREATE PROCEDURE `TournamentSeedsSet`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _Seeds     JSON,               -- by hand: [{"e": EntryID, "s": 1}, ...] (an empty array clears them)
    IN _LadderID  INT UNSIGNED,       -- or from a ladder of the club (task 73): its order, the top _Count entries
    IN _Count     TINYINT UNSIGNED
)
MyProc:BEGIN
    -- THE SEEDS (PLAN §4.21 step 3; task 74): the president or the secretary (117002), before the draw (118142). BY HAND: seeds 1..k,
    -- each once, each an entered entry of the event; FROM A LADDER (singles only): the entered members in the ladder's order, the
    -- first _Count of them that are on it. At most half the field (k <= entries / 2, rounded down; one for two). Anything else 118141.
    -- The draw puts seeds 1 and 2 at the two ends, 3 and 4 in the other quarters, and gives the byes to the top seeds
    -- (tournamentRules.ts makeDraw).
    -- Codes: 117002 | 117003 | 117004 | 118035-118037 | 118130 | 118141 | 118142.
    -- Sets: seeds { EntryID, Seed }.
    DECLARE myclub, mytournament, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myref TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myestatus, mykind VARCHAR(10) DEFAULT '';
    DECLARE myn, myk, mygood, mymaxs, mydistinct INT DEFAULT 0;
    DECLARE myladder INT UNSIGNED DEFAULT IFNULL(_LadderID, 0);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TournamentSeedsSet: ', IFNULL(@myerr, '')), 100));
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
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentSeeds`;
    CREATE TEMPORARY TABLE `tmpTournamentSeeds` (
        `EntryID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Seed`    int NOT NULL
    ) ENGINE=InnoDB;
    START TRANSACTION;
    SELECT e.`TournamentEventID`, e.`Status`, e.`Kind` INTO mylock, myestatus, mykind FROM `TournamentEvents` e WHERE e.`TournamentEventID` = _EventID FOR UPDATE;
    IF myestatus NOT IN ('open', 'closed') THEN
        ROLLBACK;
        SELECT 118142 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO myn FROM `TournamentEntries` en WHERE en.`TournamentEventID` = _EventID AND en.`Status` = 'entered';
    IF myladder > 0 THEN
        IF mykind <> 'singles' OR NOT EXISTS (SELECT 1 FROM `Ladders` l WHERE l.`LadderID` = myladder AND l.`ClubID` = myclub)
           OR IFNULL(_Count, 0) < 1 OR _Count > FLOOR(myn / 2) THEN
            ROLLBACK;
            SELECT 118141 AS exit_code; LEAVE MyProc;
        END IF;
        INSERT INTO `tmpTournamentSeeds` (`EntryID`, `Seed`)
            SELECT x.`EntryID`, x.`Seed` FROM (
                SELECT en.`EntryID`, ROW_NUMBER() OVER (ORDER BY lp.`Position`, en.`EntryID`) AS `Seed`
                FROM `TournamentEntries` en
                INNER JOIN `LadderPlayers` lp ON lp.`LadderID` = myladder AND lp.`MemberID` = en.`MemberID` AND lp.`Status` = 'active' AND lp.`Position` IS NOT NULL
                WHERE en.`TournamentEventID` = _EventID AND en.`Status` = 'entered'
            ) x WHERE x.`Seed` <= _Count;
    ELSE
        IF _Seeds IS NULL OR JSON_TYPE(_Seeds) <> 'ARRAY' THEN
            ROLLBACK;
            SELECT 118141 AS exit_code; LEAVE MyProc;
        END IF;
        SET myk = JSON_LENGTH(_Seeds);
        INSERT IGNORE INTO `tmpTournamentSeeds` (`EntryID`, `Seed`)
            SELECT j.`e`, j.`s` FROM JSON_TABLE(_Seeds, '$[*]' COLUMNS (`e` INT UNSIGNED PATH '$.e' NULL ON ERROR, `s` INT PATH '$.s' NULL ON ERROR)) j
            WHERE j.`e` IS NOT NULL AND j.`s` IS NOT NULL;
        SELECT COUNT(*), COUNT(DISTINCT t.`Seed`), IFNULL(MAX(t.`Seed`), 0) INTO mygood, mydistinct, mymaxs
            FROM `tmpTournamentSeeds` t
            INNER JOIN `TournamentEntries` en ON en.`EntryID` = t.`EntryID` AND en.`TournamentEventID` = _EventID AND en.`Status` = 'entered'
            WHERE t.`Seed` >= 1;
        IF mygood <> myk OR mydistinct <> myk OR mymaxs <> myk OR myk > FLOOR(myn / 2) THEN
            ROLLBACK;
            SELECT 118141 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `TournamentEntries` SET `Seed` = NULL WHERE `TournamentEventID` = _EventID AND `Seed` IS NOT NULL;
    UPDATE `TournamentEntries` en INNER JOIN `tmpTournamentSeeds` t ON t.`EntryID` = en.`EntryID` SET en.`Seed` = t.`Seed`
        WHERE en.`TournamentEventID` = _EventID;
    COMMIT;
    SELECT 'seeds' AS _set, en.`EntryID`, en.`Seed` FROM `TournamentEntries` en
        WHERE en.`TournamentEventID` = _EventID AND en.`Seed` IS NOT NULL ORDER BY en.`Seed`;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentSeeds`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
