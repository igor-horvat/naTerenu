USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSafeguardingSet`;
DELIMITER $$
CREATE PROCEDURE `ClubSafeguardingSet`(
    IN _UserID       INT UNSIGNED,
    IN _ClubID       INT UNSIGNED,
    IN _TargetUserID INT UNSIGNED      -- 0 = nobody
)
MyProc:BEGIN
    -- THE SAFEGUARDING CONTACT (PLAN §3.1 step 5): the person in the club who gets the reports
    -- of a concern (task 18). THE PRESIDENT names them, and it must be somebody who holds an
    -- active role in THIS club (117027) -- the id is checked here, never trusted.
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117027.
    -- Sets: club { ClubID, SafeguardingUserID, SafeguardingName }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mytarget INT UNSIGNED DEFAULT NULLIF(IFNULL(_TargetUserID, 0), 0);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mytarget IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = mytarget AND r.`Active` = 1) THEN
        SELECT 117027 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Clubs` SET `SafeguardingUserID` = mytarget WHERE `ClubID` = _ClubID;
    SELECT 'club' AS _set, _ClubID AS `ClubID`, mytarget AS `SafeguardingUserID`,
        (SELECT TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) FROM `Users` u WHERE u.`UserID` = mytarget) AS `SafeguardingName`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
