USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChildWorkBanLift`;
DELIMITER $$
CREATE PROCEDURE `ChildWorkBanLift`(
    IN _UserID  INT UNSIGNED,
    IN _BanID   INT UNSIGNED,
    IN _Reason  VARCHAR(12),       -- case_closed | acquitted | mistake | other (never a text)
    IN _Session CHAR(36)
)
MyProc:BEGIN
    -- A CHILD-WORK BAN LIFTED (PLAN §4.13 step 3; task 21): THE PRESIDENT ONLY, THE STEP-UP, AUDITED by the route
    -- (background.ban-lift). The row stays (LiftedAt, who, a reason from the list -- never a text). In the same transaction the
    -- conversations follow the person's roles again (ChatExclusionLift) when no other ban of theirs is open; THE GROUPS ARE
    -- NOT GIVEN BACK: the board assigns them again by hand. LOGGED ('background' / 'change' / 'ban').
    -- Codes: 117894 | 117001 | 117891 | 117892 | 117401 | 117003 / 117004 | 117902 already lifted | 117903 the reason | 117919.
    -- Sets: result { BanID, LiftedAt }, then BackgroundPersonSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub, mysubject INT UNSIGNED DEFAULT 0;
    DECLARE mylifted DATETIME DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ChildWorkBanLift: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    SELECT w.`ClubID`, w.`UserID`, w.`LiftedAt` INTO myclub, mysubject, mylifted FROM `ChildWorkBans` w WHERE w.`BanID` = _BanID LIMIT 1;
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
    IF IFNULL(_Reason, '') NOT IN ('case_closed', 'acquitted', 'mistake', 'other') THEN
        SELECT 117903 AS exit_code; LEAVE MyProc;
    END IF;
    SET mybyname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    UPDATE `ChildWorkBans` SET `LiftedAt` = NOW(), `LiftedByUserID` = _UserID, `LiftedByName` = mybyname, `LiftReason` = _Reason, `ChangedAt` = NOW()
        WHERE `BanID` = _BanID;
    IF IFNULL(mysubject, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `ChildWorkBans` w WHERE w.`ClubID` = myclub AND w.`UserID` = mysubject AND w.`LiftedAt` IS NULL) THEN
        CALL `ChatExclusionLift`(myclub, mysubject, _UserID);
    END IF;
    CALL `SensitiveSubjectsReset`();
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = mysubject;
    CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'background', 'change', 'ban', NULL, NULL, NULL, _Session);
    COMMIT;
    SELECT 'result' AS _set, _BanID AS `BanID`, myclub AS `ClubID`, mysubject AS `UserID`, (SELECT w.`LiftedAt` FROM `ChildWorkBans` w WHERE w.`BanID` = _BanID) AS `LiftedAt`;
    CALL `BackgroundPersonSets`(myclub, IFNULL(mysubject, 0), myrole, mypres, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
