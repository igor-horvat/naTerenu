USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchResultSet`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchResultSet`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE,
    IN _Our       SMALLINT UNSIGNED,
    IN _Their     SMALLINT UNSIGNED,
    IN _Text      VARCHAR(60),        -- volleyball's sets ("25:21 18:25 15:9"), else ''
    IN _Clear     TINYINT UNSIGNED    -- 1 = back to the score of the taps
)
MyProc:BEGIN
    -- A RESULT TYPED BY HAND (PLAN §4.24 step 4; task 79): when nobody kept the match in the app, or it went wrong. A picker
    -- (TeamMatchWriteCheck), from the match's day (118203). It WINS over the taps until cleared (_Clear: the taps' score again, and the
    -- state they give). Finished, the result told once (TeamMatchResultTell). Sets: match {...}, alerts.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch INT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE mystart DATETIME DEFAULT NULL;
    DECLARE myour, mytheir SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mytext VARCHAR(60) DEFAULT '';
    DECLARE mytaps INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchResultSet: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    CALL `TeamMatchWriteCheck`(_UserID, _EventID, _OccurDate, 'picker', mycode, myclub, mysport);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT o.`StartLocal` INTO mystart FROM `tmpEventOcc` o LIMIT 1;
    IF DATE(mystart) > DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) THEN
        SELECT 118203 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Clear, 0) = 0 AND (_Our IS NULL OR _Their IS NULL OR _Our > 999 OR _Their > 999) THEN
        SELECT 118205 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `TeamMatchEnsure`(myclub, _EventID, _OccurDate, mysport, _UserID, mymatch);
    IF IFNULL(_Clear, 0) = 1 THEN
        SELECT COUNT(*) INTO mytaps FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch;
        CALL `TeamMatchScoreFill`(mymatch, myour, mytheir, mytext);
        SET mystatus = IF(EXISTS (SELECT 1 FROM `TeamMatchEvents` x WHERE x.`TeamMatchID` = mymatch AND x.`Kind` = 'end' AND x.`Undone` = 0), 'finished',
                          IF(mytaps > 0, 'live', 'planned'));
        UPDATE `TeamMatches` SET `ScoreSource` = IF(mytaps > 0, 'live', ''), `OurScore` = IF(mytaps > 0, myour, NULL), `TheirScore` = IF(mytaps > 0, mytheir, NULL),
            `ScoreText` = IF(mytaps > 0, mytext, ''), `Status` = mystatus, `FinishedAt` = IF(mystatus = 'finished', `FinishedAt`, NULL), `UpdatedAt` = NOW()
            WHERE `TeamMatchID` = mymatch;
    ELSE
        UPDATE `TeamMatches` SET `ScoreSource` = 'hand', `OurScore` = _Our, `TheirScore` = _Their, `ScoreText` = LEFT(TRIM(IFNULL(_Text, '')), 60),
            `Status` = 'finished', `FinishedAt` = IFNULL(`FinishedAt`, UTC_TIMESTAMP(3)), `UpdatedAt` = NOW()
            WHERE `TeamMatchID` = mymatch;
        CALL `TeamMatchResultTell`(mymatch, _UserID);
    END IF;
    COMMIT;
    SELECT 'match' AS _set, tm.`TeamMatchID`, tm.`ClubID`, tm.`EventID`, tm.`OccurDate`, tm.`Status`, tm.`OurScore`, tm.`TheirScore`, tm.`ScoreText`, tm.`ScoreSource`
        FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
