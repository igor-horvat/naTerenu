USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchScoreFill`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchScoreFill`(
    IN  _TeamMatchID INT UNSIGNED,
    OUT _Our         SMALLINT UNSIGNED,
    OUT _Their       SMALLINT UNSIGNED,
    OUT _Text        VARCHAR(60)
)
MyProc:BEGIN
    -- INTERNAL (task 79): THE SCORE FROM THE TAPS, teamMatchRules.ts scoreOf's TWIN (teamMatches.db.spec.ts on random taps). The taps that
    -- count: not undos, not undone. Goals and points: each side's goals' points added up (a goal 1, basketball's 1-3). Sets: each set's
    -- points (every point or goal tap 1), a set FINISHED (its period_end tapped) won by the side with more; the text the sets' points
    -- in order ("25:21 18:25 15:9", the one still played last).
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE myscore VARCHAR(6) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Our = 0, _Their = 0, _Text = '';
    SELECT tm.`SportCode` INTO mysport FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = _TeamMatchID;
    CALL `TeamMatchSportFill`(mysport);
    SELECT s.`Score` INTO myscore FROM `tmpMatchSports` s LIMIT 1;
    IF myscore <> 'sets' THEN
        SELECT IFNULL(SUM(IF(x.`Side` = 'us', LEAST(3, GREATEST(1, x.`Points`)), 0)), 0), IFNULL(SUM(IF(x.`Side` = 'them', LEAST(3, GREATEST(1, x.`Points`)), 0)), 0)
            INTO _Our, _Their
            FROM `TeamMatchEvents` x
            WHERE x.`TeamMatchID` = _TeamMatchID AND x.`Kind` IN ('goal', 'point') AND x.`Undone` = 0;
        LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpSetScores`;
    CREATE TEMPORARY TABLE `tmpSetScores` (
        `Period` int(11) NOT NULL,
        `Us`     int(11) NOT NULL DEFAULT '0',
        `Them`   int(11) NOT NULL DEFAULT '0',
        `Done`   tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        PRIMARY KEY (`Period`)
    ) ENGINE=InnoDB;
    INSERT INTO `tmpSetScores` (`Period`, `Us`, `Them`, `Done`)
        SELECT x.`Period`, SUM(x.`Kind` IN ('goal', 'point') AND x.`Side` = 'us'), SUM(x.`Kind` IN ('goal', 'point') AND x.`Side` = 'them'),
            MAX(x.`Kind` = 'period_end')
        FROM `TeamMatchEvents` x
        WHERE x.`TeamMatchID` = _TeamMatchID AND x.`Kind` IN ('goal', 'point', 'period_end') AND x.`Undone` = 0
        GROUP BY x.`Period`;
    SELECT IFNULL(SUM(`Done` = 1 AND `Us` > `Them`), 0), IFNULL(SUM(`Done` = 1 AND `Them` > `Us`), 0),
        IFNULL(LEFT(GROUP_CONCAT(CONCAT(`Us`, ':', `Them`) ORDER BY `Period` SEPARATOR ' '), 60), '')
        INTO _Our, _Their, _Text
        FROM `tmpSetScores` WHERE `Us` + `Them` > 0 OR `Done` = 1;
    DROP TEMPORARY TABLE IF EXISTS `tmpSetScores`;
END $$

DELIMITER ;
