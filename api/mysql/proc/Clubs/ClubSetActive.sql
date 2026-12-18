USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSetActive`;
DELIMITER $$
CREATE PROCEDURE `ClubSetActive`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED       -- 0 = none (leave "Klub" mode)
)
MyProc:BEGIN
    -- The active club of "Klub" mode (PLAN §2.3: UserSettings.ActiveClubID, like iZgrada's
    -- active building and mojaRunda's active venue): kept on the server, so a second device
    -- opens the same one. ONLY A CLUB WHERE THE CALLER HAS A CLUB ROLE, and that is not closed.
    -- Being a parent there is not enough: "Moje" mode never has an active club.
    -- Codes: 117001 no such club | 117005 no club role there | 117003 closed.
    -- Sets: settings { ActiveClubID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    IF IFNULL(_ClubID, 0) > 0 THEN
        CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
        IF myfound = 0 THEN
            SELECT 117001 AS exit_code; LEAVE MyProc;
        END IF;
        IF myrole = 0 THEN
            SELECT 117005 AS exit_code; LEAVE MyProc;
        END IF;
        IF mystatus = 'closed' THEN
            SELECT 117003 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    INSERT IGNORE INTO `UserSettings` (`UserID`) VALUES (_UserID);
    UPDATE `UserSettings` SET `ActiveClubID` = NULLIF(IFNULL(_ClubID, 0), 0) WHERE `UserID` = _UserID;
    SELECT 'settings' AS _set, NULLIF(IFNULL(_ClubID, 0), 0) AS `ActiveClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
