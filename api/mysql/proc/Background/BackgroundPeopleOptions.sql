USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundPeopleOptions`;
DELIMITER $$
CREATE PROCEDURE `BackgroundPeopleOptions`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Search VARCHAR(60)          -- '' = the first 50 by surname
)
MyProc:BEGIN
    -- WHOM THE PRESIDENT MAY ADD to the people who need a posebno uvjerenje ("a volunteer, a driver": PLAN §4.13 step 1; task
    -- 21): the accounts the club knows (ClubPeopleFill) -- names and how each is tied to the club (roles, a guardian / helper
    -- of a member, a member), NEVER A CONTACT and never which child. Holds no criminal-record data. THE PRESIDENT ONLY
    -- (117892; 117891 for the rest). Sets: people [{ UserID, Name, Surname, Roles, Guardian, Helper, Member, OnList }] (at most 50).
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysearch VARCHAR(62) DEFAULT CONCAT('%', TRIM(IFNULL(_Search, '')), '%');
    CALL `BackgroundAccess`(_UserID, _ClubID, mycode, myrole, mypres, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117892 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPeopleFill`(_ClubID);
    SELECT 'people' AS _set, t.`UserID`, u.`Name`, u.`Surname`, t.`Roles`, t.`Guardian`, t.`Helper`, t.`Member`,
        IF(EXISTS (SELECT 1 FROM `BackgroundAdded` b WHERE b.`ClubID` = _ClubID AND b.`UserID` = t.`UserID` AND b.`EndedAt` IS NULL), 1, 0) AS `OnList`
        FROM `tmpClubPeople` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        WHERE CONCAT(u.`Name`, ' ', u.`Surname`) LIKE mysearch OR CONCAT(u.`Surname`, ' ', u.`Name`) LIKE mysearch
        ORDER BY u.`Surname`, u.`Name` LIMIT 50;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
