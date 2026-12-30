USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChildWorkBanStepSet`;
DELIMITER $$
CREATE PROCEDURE `ChildWorkBanStepSet`(
    IN _UserID  INT UNSIGNED,
    IN _BanID   INT UNSIGNED,
    IN _Step    VARCHAR(10),       -- contract | office
    IN _State   VARCHAR(4),        -- open | done | na
    IN _DoneOn  DATE,              -- done: the day (NULL = today)
    IN _Session CHAR(36)
)
MyProc:BEGIN
    -- ONE OF A CONVICTION'S DATED STEPS MARKED (PLAN §4.13 step 3 "the app stores the dates and 'done'"; task 21): the contract
    -- ended (by + 8 days) or the office left (by + 30 days) -- done on a day, n/a, or open again. THE PRESIDENT ONLY, THE
    -- STEP-UP. LOGGED ('background' / 'change' / 'ban'). Codes: 117894 no such ban of a club of yours | 117001 | 117891 | 117892
    -- | 117401 | 117003 / 117004 | 117902 lifted | 117903 not a conviction's step, or a bad state | 117901 the day | 117919.
    -- Sets: result { BanID }, then BackgroundPersonSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub, mysubject INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(12) DEFAULT '';
    DECLARE mylifted DATETIME DEFAULT NULL;
    DECLARE myconv, mydone DATE DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ChildWorkBanStepSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    SELECT w.`ClubID`, w.`UserID`, w.`Kind`, w.`LiftedAt`, w.`ConvictionOn` INTO myclub, mysubject, mykind, mylifted, myconv
        FROM `ChildWorkBans` w WHERE w.`BanID` = _BanID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117894 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `BackgroundAccess`(_UserID, myclub, mycode, myrole, mypres, mywc);
    IF mycode = 117001 THEN
        SELECT 117894 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117892 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: child: a ban on working with children is always recorded and carried out
    IF mywc NOT IN (0, 117401) THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF mylifted IS NOT NULL THEN
        SELECT 117902 AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind <> 'conviction' OR IFNULL(_Step, '') NOT IN ('contract', 'office') OR IFNULL(_State, '') NOT IN ('open', 'done', 'na') THEN
        SELECT 117903 AS exit_code; LEAVE MyProc;
    END IF;
    IF _State = 'done' THEN
        SET mydone = IFNULL(_DoneOn, mytoday);
        IF mydone > mytoday OR mydone < IFNULL(myconv, mydone) THEN
            SELECT 117901 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    IF _Step = 'contract' THEN
        UPDATE `ChildWorkBans` SET `ContractStep` = _State, `ContractDoneOn` = mydone, `ChangedAt` = NOW() WHERE `BanID` = _BanID;
    ELSE
        UPDATE `ChildWorkBans` SET `OfficeStep` = _State, `OfficeDoneOn` = mydone, `ChangedAt` = NOW() WHERE `BanID` = _BanID;
    END IF;
    CALL `SensitiveSubjectsReset`();
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = mysubject;
    CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'background', 'change', 'ban', NULL, NULL, NULL, _Session);
    COMMIT;
    SELECT 'result' AS _set, _BanID AS `BanID`, myclub AS `ClubID`, mysubject AS `UserID`;
    CALL `BackgroundPersonSets`(myclub, IFNULL(mysubject, 0), myrole, mypres, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
