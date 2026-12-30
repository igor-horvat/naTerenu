USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchSportFill`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchSportFill`(
    IN _Code VARCHAR(30)     -- Sports.Code of the match's sport
)
MyProc:BEGIN
    DECLARE myhas INT DEFAULT 0;
    -- INTERNAL (task 79; PLAN §4.24): A TEAM SPORT'S MATCH RULES into tmpMatchSport (one row): the six sports with a lineup, any
    -- other team sport the plain list (Code ''). THE TWIN of teamMatchRules.ts TEAM_MATCH_SPORTS / PLAIN_LIST: the lines between
    -- the markers are compared with it by teamMatches.spec.ts (Positions and Taps as comma lists, in the file's order).
    DROP TEMPORARY TABLE IF EXISTS `tmpMatchSports`;
    CREATE TEMPORARY TABLE `tmpMatchSports` (
        `Code`          varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Lineup`        tinyint(1) UNSIGNED NOT NULL,
        `OnFieldMin`    tinyint(3) UNSIGNED NOT NULL,
        `OnFieldMax`    tinyint(3) UNSIGNED NOT NULL,
        `SquadMax`      tinyint(3) UNSIGNED NOT NULL,
        `NumberMin`     tinyint(3) UNSIGNED NOT NULL,
        `NumberMax`     tinyint(3) UNSIGNED NOT NULL,
        `Positions`     varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Goalkeeper`    varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Periods`       tinyint(3) UNSIGNED NOT NULL,
        `PeriodMinutes` tinyint(3) UNSIGNED NOT NULL,
        `ExtraPeriods`  tinyint(3) UNSIGNED NOT NULL,
        `ExtraMinutes`  tinyint(3) UNSIGNED NOT NULL,
        `Score`         varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Taps`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Clock`         varchar(8) COLLATE utf8mb4_unicode_ci NOT NULL,
        `MedicalBlock`  tinyint(1) UNSIGNED NOT NULL,
        PRIMARY KEY (`Code`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT INTO `tmpMatchSports` VALUES
        -- MATCH-SPORTS-BEGIN
        ('nogomet',   1, 5, 11, 23, 1, 99, 'GK,DF,MF,FW',          'GK', 2, 45, 2, 15, 'goals',  'goal,yellow,red,sub',            'running', 1),
        ('futsal',    1, 5,  5, 14, 1, 99, 'GK,FX,WG,PV',          'GK', 2, 20, 2,  5, 'goals',  'goal,yellow,red,sub',            'stopped', 1),
        ('rukomet',   1, 7,  7, 16, 1, 99, 'GK,LW,LB,CB,RB,RW,PV', 'GK', 2, 30, 2,  5, 'goals',  'goal,yellow,suspension,red,sub', 'stopped', 1),
        ('kosarka',   1, 5,  5, 12, 0, 99, 'PG,SG,SF,PF,C',        '',   4, 10, 4,  5, 'points', 'goal,foul,sub',                  'stopped', 1),
        ('odbojka',   1, 6,  6, 14, 1, 99, 'S,OH,MB,OP,L',         '',   5,  0, 0,  0, 'sets',   'point,yellow,red,sub',           'none',    1),
        ('vaterpolo', 1, 7,  7, 15, 1, 15, 'GK,CF,CB,WG,PT',       'GK', 4,  8, 0,  0, 'goals',  'goal,suspension,red,sub',        'stopped', 1),
        ('',          0, 1, 30, 40, 0, 99, '',                     '',   2, 30, 2, 10, 'goals',  'goal,yellow,red,sub',            'running', 1);
        -- MATCH-SPORTS-END
    -- a temporary table cannot be read twice in one statement: counted first
    SELECT COUNT(*) INTO myhas FROM `tmpMatchSports` WHERE `Code` = IFNULL(_Code, '');
    DELETE FROM `tmpMatchSports` WHERE `Code` <> IF(myhas > 0, IFNULL(_Code, ''), '');
END $$

DELIMITER ;
