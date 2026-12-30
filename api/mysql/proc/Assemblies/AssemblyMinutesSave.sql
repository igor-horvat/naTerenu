USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyMinutesSave`;
DELIMITER $$
CREATE PROCEDURE `AssemblyMinutesSave`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED,          -- the session
    IN _Text   MEDIUMTEXT             -- the minutes' text as the recorder edited the app's draft
)
MyProc:BEGIN
    -- THE MINUTES' TEXT SAVED (task 82; PLAN §4.27 step 6): the app drafts it from the session (voteSession.ts minutesDraft), the
    -- recorder edits it. The desk (AssemblyAccess _Desk: 118266), ClubWriteCheck, the session ended or postponed (118289), the minutes
    -- not locked (118289), 10 .. 60 000 characters (118289). Saved again and again until the lock. Sets: minutes { VoteID, SavedAt }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfinished, mylocked DATETIME DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyMinutesSave: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mydesk = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Text, ''))) NOT BETWEEN 10 AND 60000 THEN
        SELECT 118289 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`Status`, v.`FinishedAt` INTO mystatus, myfinished FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    SELECT m.`LockedAt` INTO mylocked FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
    IF myfinished IS NULL OR mystatus = 'cancelled' OR mylocked IS NOT NULL THEN
        ROLLBACK;
        SELECT 118289 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `AssemblyMinutes` (`VoteID`, `Text`, `SavedByUserID`, `SavedByName`, `SavedAt`)
        VALUES (_VoteID, TRIM(_Text), _UserID, IFNULL(myname, ''), UTC_TIMESTAMP())
        ON DUPLICATE KEY UPDATE `Text` = VALUES(`Text`), `SavedByUserID` = VALUES(`SavedByUserID`), `SavedByName` = VALUES(`SavedByName`),
                                `SavedAt` = VALUES(`SavedAt`);
    COMMIT;
    SELECT 'minutes' AS _set, _VoteID AS `VoteID`, DATE_FORMAT(m.`SavedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `SavedAt`, myclub AS `ClubID`
        FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
