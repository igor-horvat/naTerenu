USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundCheckDelete`;
DELIMITER $$
CREATE PROCEDURE `BackgroundCheckDelete`(
    IN _UserID  INT UNSIGNED,
    IN _CheckID INT UNSIGNED,
    IN _Session CHAR(36)
)
MyProc:BEGIN
    -- A CHECK RECORDED BY MISTAKE (task 21): the president, the secretary by the switch; THE STEP-UP. LOGGED as 'delete' /
    -- 'check'. Codes: 117894 no such check of a club of yours | 117001 | 117891 | 117401 | 117003 / 117004 | 117919.
    -- Sets: result { BackgroundCheckID, Deleted }, then BackgroundPersonSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub, mysubject INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BackgroundCheckDelete: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    SELECT b.`ClubID`, b.`UserID` INTO myclub, mysubject FROM `BackgroundChecks` b WHERE b.`BackgroundCheckID` = _CheckID LIMIT 1;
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
    -- plan-open: law: criminal-record data entered by mistake can always be removed
    IF mywc NOT IN (0, 117401) THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    DELETE FROM `BackgroundChecks` WHERE `BackgroundCheckID` = _CheckID;
    CALL `SensitiveSubjectsReset`();
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = mysubject;
    CALL `SensitiveAccessLogAdd`(myclub, _UserID, myrole, 'background', 'delete', 'check', NULL, NULL, NULL, _Session);
    COMMIT;
    SELECT 'result' AS _set, _CheckID AS `BackgroundCheckID`, 1 AS `Deleted`, mysubject AS `UserID`, myclub AS `ClubID`;
    CALL `BackgroundPersonSets`(myclub, IFNULL(mysubject, 0), myrole, mypres, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
