USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubFeePlanSave`;
DELIMITER $$
CREATE PROCEDURE `ClubFeePlanSave`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _FeePlanID   INT UNSIGNED,    -- 0 = a new plan
    IN _SeasonID    INT UNSIGNED,
    IN _Name        VARCHAR(80),
    IN _IncomeType  VARCHAR(12),
    IN _AmountCents INT UNSIGNED,
    IN _Rhythm      VARCHAR(10),
    IN _Months      VARCHAR(40),     -- '9,10,11' (1..12, no spaces): see tables/228_FeePlans.sql
    IN _DueDay      INT UNSIGNED,
    IN _OneOffDate  DATE,
    IN _GroupIDs    TEXT,            -- '3,7' = the plan's groups (of its season); '' = none
    IN _Categories  VARCHAR(60),     -- 'active,supporting' or ''
    IN _Active      TINYINT UNSIGNED,
    IN _Note        VARCHAR(500)
)
MyProc:BEGIN
    -- MAKE OR CHANGE A FEE PLAN (PLAN §4.3 step 1; task 12): THE TREASURER OR THE PRESIDENT. A new
    -- plan gets THE NEXT NUMBER IN THE CLUB (the club's row is locked, so two saves never share
    -- one); the number and the season never change afterwards -- the number is in every reference.
    -- A plan is switched off (_Active 0), never deleted. A change holds for charges issued from
    -- now on: an issued charge keeps the name, the type and the amount it was issued with.
    -- NO INVOICE IS ISSUED, whatever the income type.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117010 | 117601 no such plan of this club
    --        | 117602 the data (name, type, amount above zero, rhythm, months, due day 1..28, a
    --          one-off's date, the categories) | 117603 a group that is not of the plan's season
    --        | 117604 the club has 8999 plans (task 71: P3 9000..9999 are the courts' charges, CourtPlanNoNext).
    -- Sets: plan { FeePlanID, ClubID, PlanNo }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myplan INT UNSIGNED DEFAULT IFNULL(_FeePlanID, 0);
    DECLARE myseason, myno, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mymonths VARCHAR(40) DEFAULT REPLACE(IFNULL(_Months, ''), ' ', '');
    DECLARE mycats VARCHAR(60) DEFAULT REPLACE(IFNULL(_Categories, ''), ' ', '');
    DECLARE mygroups TEXT DEFAULT REPLACE(IFNULL(_GroupIDs, ''), ' ', '');
    DECLARE myname VARCHAR(80) DEFAULT TRIM(IFNULL(_Name, ''));
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubFeePlanSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myplan > 0 THEN
        SET myseason = IFNULL((SELECT p.`SeasonID` FROM `FeePlans` p WHERE p.`FeePlanID` = myplan AND p.`ClubID` = _ClubID LIMIT 1), 0);
        IF myseason = 0 THEN
            SELECT 117601 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SET myseason = IFNULL((SELECT s.`SeasonID` FROM `Seasons` s WHERE s.`SeasonID` = _SeasonID AND s.`ClubID` = _ClubID LIMIT 1), 0);
    END IF;
    IF myseason = 0 OR myname = '' OR IFNULL(_AmountCents, 0) = 0 OR _AmountCents > 100000000
            OR IFNULL(_IncomeType, '') NOT IN ('membership', 'training', 'camp', 'event_fee', 'other')
            OR IFNULL(_Rhythm, '') NOT IN ('monthly', 'season', 'term', 'one_off')
            OR mymonths NOT REGEXP '^((1[0-2]|[1-9])(,(1[0-2]|[1-9]))*)?$'
            OR (_Rhythm = 'term' AND mymonths = '')
            OR (_Rhythm = 'season' AND mymonths LIKE '%,%')
            OR (_Rhythm = 'one_off' AND _OneOffDate IS NULL)
            OR (_Rhythm <> 'one_off' AND (IFNULL(_DueDay, 0) < 1 OR _DueDay > 28))
            OR mycats NOT REGEXP '^((active|supporting|honorary|executive)(,(active|supporting|honorary|executive))*)?$'
            OR mygroups NOT REGEXP '^([0-9]+(,[0-9]+)*)?$' THEN
        SELECT 117602 AS exit_code; LEAVE MyProc;
    END IF;
    IF mygroups <> '' AND EXISTS (
            SELECT 1 FROM JSON_TABLE(CONCAT('[', mygroups, ']'), '$[*]' COLUMNS (`GroupID` INT UNSIGNED PATH '$')) j
            LEFT JOIN `ClubGroups` g ON g.`GroupID` = j.`GroupID` AND g.`ClubID` = _ClubID AND g.`SeasonID` = myseason
            WHERE g.`GroupID` IS NULL) THEN
        SELECT 117603 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myplan = 0 THEN
        SELECT c.`ClubID` INTO mylock FROM `Clubs` c WHERE c.`ClubID` = _ClubID FOR UPDATE;
        SET myno = IFNULL((SELECT MAX(p.`PlanNo`) FROM `FeePlans` p WHERE p.`ClubID` = _ClubID), 0) + 1;
        IF myno > 8999 THEN
            ROLLBACK;
            SELECT 117604 AS exit_code; LEAVE MyProc;
        END IF;
        INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`, `OneOffDate`, `Categories`,
                `Active`, `Note`, `CreatedByUserID`)
            VALUES (_ClubID, myseason, myno, myname, _IncomeType, _AmountCents, _Rhythm, IF(_Rhythm = 'one_off', '', mymonths),
                IF(_Rhythm = 'one_off', LEAST(DAY(_OneOffDate), 28), _DueDay), IF(_Rhythm = 'one_off', _OneOffDate, NULL), mycats,
                IF(IFNULL(_Active, 1) = 0, 0, 1), LEFT(TRIM(IFNULL(_Note, '')), 500), _UserID);
        SET myplan = LAST_INSERT_ID();
    ELSE
        UPDATE `FeePlans` SET `Name` = myname, `IncomeType` = _IncomeType, `AmountCents` = _AmountCents, `Rhythm` = _Rhythm,
               `Months` = IF(_Rhythm = 'one_off', '', mymonths), `DueDay` = IF(_Rhythm = 'one_off', LEAST(DAY(_OneOffDate), 28), _DueDay),
               `OneOffDate` = IF(_Rhythm = 'one_off', _OneOffDate, NULL), `Categories` = mycats, `Active` = IF(IFNULL(_Active, 1) = 0, 0, 1),
               `Note` = LEFT(TRIM(IFNULL(_Note, '')), 500)
            WHERE `FeePlanID` = myplan;
        SET myno = (SELECT p.`PlanNo` FROM `FeePlans` p WHERE p.`FeePlanID` = myplan);
    END IF;
    DELETE FROM `FeePlanGroups` WHERE `FeePlanID` = myplan;
    IF mygroups <> '' THEN
        INSERT IGNORE INTO `FeePlanGroups` (`FeePlanID`, `GroupID`)
            SELECT myplan, j.`GroupID` FROM JSON_TABLE(CONCAT('[', mygroups, ']'), '$[*]' COLUMNS (`GroupID` INT UNSIGNED PATH '$')) j;
    END IF;
    COMMIT;
    SELECT 'plan' AS _set, myplan AS `FeePlanID`, _ClubID AS `ClubID`, myno AS `PlanNo`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
