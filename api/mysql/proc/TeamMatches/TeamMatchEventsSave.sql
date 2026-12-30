USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchEventsSave`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchEventsSave`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE,
    IN _TakeOver  TINYINT UNSIGNED,   -- 1 = "Preuzmi zapisnik": I score from now on
    IN _Taps      JSON                -- [{ ClientID, Kind, Side, Period, Minute, MemberID, InMemberID, Points, OwnGoal, UndoesClientID,
                                      --    TappedAt 'YYYY-MM-DD HH:MM:SS.mmm' UTC }], in tap order
)
MyProc:BEGIN
    -- THE MATCH AS IT IS PLAYED (PLAN §4.24 step 4; task 79): what the scorer's phone sends -- one tap at once, or every tap it kept with no
    -- signal, IN TAP ORDER. A scorer (TeamMatchWriteCheck 'scorer': a picker or a team manager of the event's groups), from the match's
    -- day (118203), not cancelled. ONE SCORER AT A TIME: the first tap claims the match (ScorerUserID); another's taps are refused
    -- (118202) unless they take over (_TakeOver) -- a tap made BEFORE the other took over still counts (a phone that was offline).
    -- EVERY TAP HAS ITS ClientID (a UUID the phone made): THE SAME BATCH SENT TWICE CHANGES NOTHING ('same'). THE CHECKS are
    -- teamMatchRules.ts tapRefusal's, in its order: 118205 a kind the sport does not tap (the other side only scores), 118207 a period out
    -- of the match's, 118197 a player not in the squad (a card names one), 118214 a substitution of one player, 118206 an undo of nothing
    -- (an undo marks its tap Undone: the log keeps both). The first tap makes the match 'live'; an `end` not undone 'finished' (told once:
    -- TeamMatchResultTell). The score is worked out again (TeamMatchScoreFill) unless a result was typed by hand.
    -- Sets: results { Idx, Result: new | same | refused, Code }, match { TeamMatchID, ClubID, EventID, Status, OurScore, TheirScore,
    -- ScoreText }, alerts (the result's, once).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch, myscorer INT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE mytaps VARCHAR(60) DEFAULT '';
    DECLARE myscorekind VARCHAR(6) DEFAULT '';
    DECLARE myperiods, myextra INT DEFAULT 0;
    DECLARE mystart DATETIME DEFAULT NULL;
    DECLARE mysince, mynow, mytapped DATETIME(3) DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mydone, myidx INT DEFAULT 0;
    DECLARE myclient, myundoes VARCHAR(40) DEFAULT '';
    DECLARE mykind VARCHAR(12) DEFAULT '';
    DECLARE mynew INT DEFAULT 0;
    DECLARE myhand TINYINT UNSIGNED DEFAULT 0;
    DECLARE myour, mytheir SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE mystatus, mywas VARCHAR(10) DEFAULT '';
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE myside VARCHAR(4) DEFAULT 'us';
    DECLARE myperiod, myminute, mypoints INT DEFAULT NULL;
    DECLARE mymember, myin INT UNSIGNED DEFAULT NULL;
    DECLARE myown TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT t.`Idx`, t.`ClientID`, t.`Kind`, IFNULL(t.`UndoesClientID`, ''), t.`TappedAt`, t.`Side`, t.`Period`, t.`Minute`,
        t.`MemberID`, t.`InMemberID`, t.`Points`, t.`OwnGoal` FROM `tmpMatchTaps` t WHERE t.`Code` = 0 ORDER BY t.`Idx`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchEventsSave: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    CALL `TeamMatchWriteCheck`(_UserID, _EventID, _OccurDate, 'scorer', mycode, myclub, mysport);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Taps IS NULL OR JSON_TYPE(_Taps) <> 'ARRAY' OR JSON_LENGTH(_Taps) > 200 THEN
        SELECT 118216 AS exit_code; LEAVE MyProc;
    END IF;
    SET mydone = 0;
    SELECT o.`StartLocal` INTO mystart FROM `tmpEventOcc` o LIMIT 1;
    SET mydone = 0;
    IF DATE(mystart) > DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) THEN
        SELECT 118203 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = UTC_TIMESTAMP(3);
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    CALL `TeamMatchEnsure`(myclub, _EventID, _OccurDate, mysport, _UserID, mymatch);
    CALL `TeamMatchSportFill`(mysport);
    SELECT s.`Taps`, s.`Score`, s.`ExtraPeriods` INTO mytaps, myscorekind, myextra FROM `tmpMatchSports` s LIMIT 1;
    SET mydone = 0;
    SELECT tm.`Periods`, IFNULL(tm.`ScorerUserID`, 0), tm.`ScorerSince`, IF(tm.`ScoreSource` = 'hand', 1, 0), tm.`Status`
        INTO myperiods, myscorer, mysince, myhand, mywas FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch;
    SET mydone = 0;

    -- ---- the taps, checked as tapRefusal does ---------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS `tmpMatchTaps`;
    CREATE TEMPORARY TABLE `tmpMatchTaps` (
        `Idx`            int(11) UNSIGNED NOT NULL,
        `ClientID`       varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Kind`           varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Side`           varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'us',
        `Period`         int(11) NULL,
        `Minute`         int(11) NULL,
        `MemberID`       int(11) UNSIGNED NULL,
        `InMemberID`     int(11) UNSIGNED NULL,
        `Points`         int(11) NOT NULL DEFAULT '1',
        `OwnGoal`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `UndoesClientID` varchar(40) COLLATE utf8mb4_unicode_ci NULL,
        `TappedAt`       datetime(3) NULL,
        `Code`           int(11) NOT NULL DEFAULT '0',
        PRIMARY KEY (`Idx`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    DROP TEMPORARY TABLE IF EXISTS `tmpMatchResults`;
    CREATE TEMPORARY TABLE `tmpMatchResults` (`Idx` int(11) UNSIGNED NOT NULL, `Result` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Code` int(11) NOT NULL DEFAULT '0', PRIMARY KEY (`Idx`)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    DROP TEMPORARY TABLE IF EXISTS `tmpMatchSquad`;
    CREATE TEMPORARY TABLE `tmpMatchSquad` (`MemberID` int(11) UNSIGNED NOT NULL, PRIMARY KEY (`MemberID`)) ENGINE=InnoDB;
    INSERT INTO `tmpMatchSquad` (`MemberID`) SELECT tp.`MemberID` FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called';
    INSERT INTO `tmpMatchTaps` (`Idx`, `ClientID`, `Kind`, `Side`, `Period`, `Minute`, `MemberID`, `InMemberID`, `Points`, `OwnGoal`, `UndoesClientID`, `TappedAt`)
        SELECT j.`idx`, LEFT(TRIM(IFNULL(j.`ClientID`, '')), 40), IFNULL(j.`Kind`, ''), IF(IFNULL(j.`Side`, 'us') = 'them', 'them', 'us'),
            j.`Period`, IF(j.`Minute` IS NULL OR j.`Minute` < 0, NULL, LEAST(j.`Minute`, 300)), NULLIF(j.`MemberID`, 0), NULLIF(j.`InMemberID`, 0),
            IFNULL(j.`Points`, 1), IF(IFNULL(j.`OwnGoal`, 0) = 1, 1, 0), NULLIF(TRIM(IFNULL(j.`UndoesClientID`, '')), ''), j.`TappedAt`
        FROM JSON_TABLE(_Taps, '$[*]' COLUMNS (
            `idx`            FOR ORDINALITY,
            `ClientID`       VARCHAR(60) PATH '$.ClientID' NULL ON EMPTY NULL ON ERROR,
            `Kind`           VARCHAR(20) PATH '$.Kind' NULL ON EMPTY NULL ON ERROR,
            `Side`           VARCHAR(10) PATH '$.Side' NULL ON EMPTY NULL ON ERROR,
            `Period`         INT PATH '$.Period' NULL ON EMPTY NULL ON ERROR,
            `Minute`         INT PATH '$.Minute' NULL ON EMPTY NULL ON ERROR,
            `MemberID`       INT UNSIGNED PATH '$.MemberID' NULL ON EMPTY NULL ON ERROR,
            `InMemberID`     INT UNSIGNED PATH '$.InMemberID' NULL ON EMPTY NULL ON ERROR,
            `Points`         INT PATH '$.Points' NULL ON EMPTY NULL ON ERROR,
            `OwnGoal`        INT PATH '$.OwnGoal' NULL ON EMPTY NULL ON ERROR,
            `UndoesClientID` VARCHAR(60) PATH '$.UndoesClientID' NULL ON EMPTY NULL ON ERROR,
            `TappedAt`       DATETIME(3) PATH '$.TappedAt' NULL ON EMPTY NULL ON ERROR)) j;
    UPDATE `tmpMatchTaps` SET `TappedAt` = mynow WHERE `TappedAt` IS NULL OR `TappedAt` > mynow;
    -- the other side has no players of ours; only a goal names an own goal
    UPDATE `tmpMatchTaps` SET `MemberID` = NULL, `InMemberID` = NULL WHERE `Side` = 'them';
    UPDATE `tmpMatchTaps` SET `OwnGoal` = 0 WHERE `Kind` <> 'goal';
    -- 118205 the kind (and a ClientID of 8-36 characters)
    UPDATE `tmpMatchTaps` SET `Code` = 118205
        WHERE CHAR_LENGTH(`ClientID`) NOT BETWEEN 8 AND 36
           OR (`Kind` NOT IN ('period_start', 'period_end', 'end', 'undo') AND FIND_IN_SET(`Kind`, mytaps) = 0)
           OR (`Side` = 'them' AND `Kind` NOT IN ('goal', 'point', 'period_start', 'period_end', 'end', 'undo'))
           OR (`Kind` = 'goal' AND `Points` NOT IN (1, 2, 3))
           OR (`Kind` = 'goal' AND myscorekind <> 'points' AND `Points` <> 1);
    -- 118207 the period
    UPDATE `tmpMatchTaps` SET `Code` = 118207
        WHERE `Code` = 0 AND `Kind` NOT IN ('undo', 'end') AND (`Period` IS NULL OR `Period` < 1 OR `Period` > myperiods + myextra);
    -- 118197 a player of ours in the squad; a card, a suspension, a foul names one
    UPDATE `tmpMatchTaps` t LEFT JOIN `tmpMatchSquad` q ON q.`MemberID` = t.`MemberID`
        SET t.`Code` = 118197
        WHERE t.`Code` = 0 AND t.`Side` = 'us' AND t.`Kind` IN ('goal', 'point', 'yellow', 'red', 'suspension', 'foul')
          AND t.`MemberID` IS NOT NULL AND q.`MemberID` IS NULL;
    UPDATE `tmpMatchTaps` SET `Code` = 118197
        WHERE `Code` = 0 AND `Kind` IN ('yellow', 'red', 'suspension', 'foul') AND `MemberID` IS NULL;
    -- 118214 a substitution: two different players; both of the squad (118197)
    UPDATE `tmpMatchTaps` SET `Code` = 118214
        WHERE `Code` = 0 AND `Kind` = 'sub' AND (`MemberID` IS NULL OR `InMemberID` IS NULL OR `MemberID` = `InMemberID`);
    UPDATE `tmpMatchTaps` t LEFT JOIN `tmpMatchSquad` q ON q.`MemberID` = t.`MemberID`
        SET t.`Code` = 118197 WHERE t.`Code` = 0 AND t.`Kind` = 'sub' AND q.`MemberID` IS NULL;
    UPDATE `tmpMatchTaps` t LEFT JOIN `tmpMatchSquad` q ON q.`MemberID` = t.`InMemberID`
        SET t.`Code` = 118197 WHERE t.`Code` = 0 AND t.`Kind` = 'sub' AND q.`MemberID` IS NULL;
    UPDATE `tmpMatchTaps` SET `Minute` = NULL WHERE myscorekind = 'sets';

    START TRANSACTION;
    -- one match's saves wait for each other (two phones at once)
    SELECT tm.`TeamMatchID` INTO mylock FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch FOR UPDATE;
    SET mydone = 0;
    SELECT IFNULL(tm.`ScorerUserID`, 0), tm.`ScorerSince` INTO myscorer, mysince FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch;
    SET mydone = 0;
    IF IFNULL(_TakeOver, 0) = 1 AND myscorer <> _UserID THEN
        UPDATE `TeamMatches` SET `ScorerUserID` = _UserID, `ScorerName` = myname, `ScorerSince` = mynow WHERE `TeamMatchID` = mymatch;
        SET myscorer = _UserID, mysince = mynow;
    END IF;
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myidx, myclient, mykind, myundoes, mytapped, myside, myperiod, myminute, mymember, myin, mypoints, myown;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        IF EXISTS (SELECT 1 FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch AND x.`ClientID` = myclient) THEN
            INSERT INTO `tmpMatchResults` (`Idx`, `Result`) VALUES (myidx, 'same');
        ELSEIF myscorer <> 0 AND myscorer <> _UserID AND mytapped > mysince THEN
            INSERT INTO `tmpMatchResults` (`Idx`, `Result`, `Code`) VALUES (myidx, 'refused', 118202);
        ELSEIF mykind = 'undo' AND NOT EXISTS (SELECT 1 FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch AND x.`ClientID` = myundoes
                                                  AND x.`Kind` <> 'undo' AND x.`Undone` = 0) THEN
            INSERT INTO `tmpMatchResults` (`Idx`, `Result`, `Code`) VALUES (myidx, 'refused', 118206);
        ELSE
            IF myscorer = 0 THEN
                UPDATE `TeamMatches` SET `ScorerUserID` = _UserID, `ScorerName` = myname, `ScorerSince` = mytapped WHERE `TeamMatchID` = mymatch;
                SET myscorer = _UserID, mysince = mytapped;
            END IF;
            IF mykind = 'undo' THEN
                UPDATE `TeamMatchEvents` SET `Undone` = 1 WHERE `TeamMatchID` = mymatch AND `ClientID` = myundoes;
            END IF;
            INSERT INTO `TeamMatchEvents` (`TeamMatchID`, `ClientID`, `Kind`, `Side`, `Period`, `Minute`, `MemberID`, `InMemberID`, `Points`, `OwnGoal`,
                    `UndoesClientID`, `TappedAt`, `ByUserID`, `ByName`)
                VALUES (mymatch, myclient, mykind, myside, IFNULL(myperiod, 0), myminute, mymember, myin,
                    IF(mykind = 'goal', mypoints, 1), myown, IF(mykind = 'undo', myundoes, NULL), mytapped, _UserID, myname);
            INSERT INTO `tmpMatchResults` (`Idx`, `Result`) VALUES (myidx, 'new');
            SET mynew = mynew + 1;
        END IF;
    END LOOP;
    CLOSE mycur;
    SET mydone = 0;
    IF mynew > 0 THEN
        -- the state: finished while an `end` stands (or a result typed by hand), else live
        SET mystatus = IF(myhand = 1 OR EXISTS (SELECT 1 FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch AND x.`Kind` = 'end' AND x.`Undone` = 0),
                          'finished', 'live');
        UPDATE `TeamMatches` SET `Status` = mystatus,
            `StartedAt` = IFNULL(`StartedAt`, (SELECT MIN(x.`TappedAt`) FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch)),
            `FinishedAt` = IF(mystatus = 'finished', IFNULL(`FinishedAt`, mynow), NULL),
            `UpdatedAt` = NOW()
            WHERE `TeamMatchID` = mymatch;
        IF myhand = 0 THEN
            CALL `TeamMatchScoreFill`(mymatch, myour, mytheir, mytext);
            UPDATE `TeamMatches` SET `OurScore` = myour, `TheirScore` = mytheir, `ScoreText` = mytext, `ScoreSource` = 'live' WHERE `TeamMatchID` = mymatch;
        END IF;
    END IF;
    SET mydone = 0;
    SELECT tm.`Status` INTO mystatus FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch;
    SET mydone = 0;
    IF mystatus = 'finished' THEN
        CALL `TeamMatchResultTell`(mymatch, _UserID);
    END IF;
    COMMIT;
    SELECT 'results' AS _set, t.`Idx`, IF(t.`Code` <> 0, 'refused', IFNULL(r.`Result`, '')) AS `Result`, IF(t.`Code` <> 0, t.`Code`, IFNULL(r.`Code`, 0)) AS `Code`
        FROM `tmpMatchTaps` t LEFT JOIN `tmpMatchResults` r ON r.`Idx` = t.`Idx` ORDER BY t.`Idx`;
    SELECT 'match' AS _set, tm.`TeamMatchID`, tm.`ClubID`, tm.`EventID`, tm.`OccurDate`, tm.`Status`, tm.`OurScore`, tm.`TheirScore`, tm.`ScoreText`,
        IF(tm.`ScorerUserID` = _UserID, 1, 0) AS `IsScorer`
        FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch;
    DROP TEMPORARY TABLE IF EXISTS `tmpMatchResults`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMatchTaps`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMatchSquad`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
