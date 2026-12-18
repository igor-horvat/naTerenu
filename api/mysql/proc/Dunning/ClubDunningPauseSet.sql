USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubDunningPauseSet`;
DELIMITER $$
CREATE PROCEDURE `ClubDunningPauseSet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Until    DATE,            -- the last day of the pause (required)
    IN _Reason   VARCHAR(300),    -- why (required, at least 3 characters: the DTO)
    IN _Today    DATE             -- Zagreb's today (the controller): the pause starts on it
)
MyProc:BEGIN
    -- PAUSE A MEMBER'S REMINDERS (PLAN §4.6 step 3; task 15): a social case, an agreement with the board. THE
    -- TREASURER OR THE PRESIDENT; the club comes from the member's row. Until is after today and at most a year
    -- ahead (117663). A member's open pause is ended first (one at a time). The reason is seen by these two roles
    -- only. Audited by the controller (dunning.pause).
    -- Codes: 117501 no such member of a club of yours | 117002 | 117003 | 117004 | 117663.
    -- Sets: pause { PauseID, ClubID, MemberID, FromDate, Until }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mypause INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT IFNULL(_Today, CURDATE());
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubDunningPauseSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Until IS NULL OR _Until <= mytoday OR _Until > mytoday + INTERVAL 366 DAY OR CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) < 3 THEN
        SELECT 117663 AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    UPDATE `DunningPauses` SET `EndedAt` = NOW(), `EndedByUserID` = _UserID, `EndedByName` = myname
        WHERE `MemberID` = _MemberID AND `EndedAt` IS NULL;
    INSERT INTO `DunningPauses` (`ClubID`, `MemberID`, `FromDate`, `Until`, `Reason`, `ByUserID`, `ByName`)
        VALUES (myclub, _MemberID, mytoday, _Until, LEFT(TRIM(_Reason), 300), _UserID, myname);
    SET mypause = LAST_INSERT_ID();
    COMMIT;
    SELECT 'pause' AS _set, p.`PauseID`, p.`ClubID`, p.`MemberID`, p.`FromDate`, p.`Until` FROM `DunningPauses` p WHERE p.`PauseID` = mypause;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
