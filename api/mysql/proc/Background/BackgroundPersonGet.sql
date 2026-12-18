USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundPersonGet`;
DELIMITER $$
CREATE PROCEDURE `BackgroundPersonGet`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _SubjectUserID INT UNSIGNED,
    IN _Session       CHAR(36)
)
MyProc:BEGIN
    -- ONE PERSON'S POSEBNO UVJERENJE AND BANS (PLAN §4.13; task 21): the president, the secretary by the switch
    -- (BackgroundAccess). The person must be one the club knows (ClubPeopleFill) or have a record here (117893 otherwise, a
    -- 403). LOGGED as 'background' / 'view' / 'person' before the answer. Sets: BackgroundPersonSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BackgroundPersonGet: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    CALL `BackgroundAccess`(_UserID, _ClubID, mycode, myrole, mypres, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPeopleFill`(_ClubID);
    IF NOT EXISTS (SELECT 1 FROM `tmpClubPeople` t WHERE t.`UserID` = _SubjectUserID)
       AND NOT EXISTS (SELECT 1 FROM `BackgroundChecks` b WHERE b.`ClubID` = _ClubID AND b.`UserID` = _SubjectUserID)
       AND NOT EXISTS (SELECT 1 FROM `ChildWorkBans` w WHERE w.`ClubID` = _ClubID AND w.`UserID` = _SubjectUserID)
       AND NOT EXISTS (SELECT 1 FROM `BackgroundAdded` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = _SubjectUserID) THEN
        SELECT 117893 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `SensitiveSubjectsReset`();
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = _SubjectUserID;
    CALL `SensitiveAccessLogAdd`(_ClubID, _UserID, myrole, 'background', 'view', 'person', NULL, NULL, NULL, _Session);
    CALL `BackgroundPersonSets`(_ClubID, _SubjectUserID, myrole, mypres, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
