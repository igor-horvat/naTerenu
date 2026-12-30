USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundPersonEnd`;
DELIMITER $$
CREATE PROCEDURE `BackgroundPersonEnd`(
    IN _UserID     INT UNSIGNED,
    IN _BgPersonID INT UNSIGNED
)
MyProc:BEGIN
    -- THE PRESIDENT TAKES SOMEBODY OFF THE LIST of the people who need a check (task 21): the row is kept with EndedAt; their
    -- checks stay (the club's record). Audited by the route (background.person). Codes: 117910 no such open row of a club of
    -- yours | 117001 | 117891 | 117892 | 117401 | 117003 / 117004. Sets: ended { BgPersonID, UserID }.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub, mysubject INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT b.`ClubID`, b.`UserID` INTO myclub, mysubject FROM `BackgroundAdded` b WHERE b.`BgPersonID` = _BgPersonID AND b.`EndedAt` IS NULL LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117910 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `BackgroundAccess`(_UserID, myclub, mycode, myrole, mypres, mywc);
    IF mycode = 117001 THEN
        SELECT 117910 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117892 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: law: the end of the work with children starts the days after which the data is deleted
    IF mywc NOT IN (0, 117401) THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `BackgroundAdded` SET `EndedAt` = NOW(), `EndedByUserID` = _UserID WHERE `BgPersonID` = _BgPersonID;
    SELECT 'ended' AS _set, _BgPersonID AS `BgPersonID`, mysubject AS `UserID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
