USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteRemind`;
DELIMITER $$
CREATE PROCEDURE `VoteRemind`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- THE BOARD REMINDS THOSE WHO HAVE NOT VOTED (task 81; PLAN §4.26 step 7). The president or the secretary (VoteBoardAccess: any
    -- other caller 118231, the treasurer 118226), ClubWriteCheck, ClubSendCheck 'parents'; the vote open (118249 before, 118250
    -- after, 118265 cancelled); at most once in 6 hours (118260). VoteRemindApply sends the alerts -- each says the vote and its end
    -- only. THE ANSWER SAYS NOTHING OF HOW MANY WERE REMINDED (that would be the turnout before the end).
    -- Sets: reminded { VoteID, RemindedAt }, alerts [{ NotificationID, UserID, Type, RefID, Message, Push }] (for the push only).
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE myopened, myfinished, myends, myreminded DATETIME DEFAULT NULL;
    DECLARE mypeople INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerrno = MYSQL_ERRNO;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('VoteRemind: error ', IFNULL(@myerrno, 0)));
        SELECT 118221 AS exit_code;
    END;
    SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF myclub = 0 OR mycode <> 0 THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118226 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CREATE TEMPORARY TABLE IF NOT EXISTS `tmpVoteTickAlerts` (
        `NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `UserID`         int(11) UNSIGNED NOT NULL,
        `Type`           varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
        `RefID`          int(11) UNSIGNED NOT NULL,
        `Message`        varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Push`           tinyint(1) UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    DELETE FROM `tmpVoteTickAlerts`;
    START TRANSACTION;
    SELECT v.`VoteID` INTO mylock FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    CALL `VoteTickApply`(_VoteID);
    SELECT v.`Status`, v.`OpenedAt`, v.`FinishedAt`, v.`EndsAt`, v.`RemindedAt` INTO mystate, myopened, myfinished, myends, myreminded
        FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    IF mystate = 'cancelled' THEN
        ROLLBACK;
        SELECT 118265 AS exit_code; LEAVE MyProc;
    END IF;
    -- task 82: a session and its rounds take no reminder (the room is there; a round lasts minutes)
    IF EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Mode` <> 'vote') THEN
        ROLLBACK;
        SELECT 118263 AS exit_code; LEAVE MyProc;
    END IF;
    IF myfinished IS NOT NULL OR myends IS NULL OR myends <= UTC_TIMESTAMP() THEN
        COMMIT;
        SELECT 118250 AS exit_code; LEAVE MyProc;
    END IF;
    IF myopened IS NULL THEN
        ROLLBACK;
        SELECT 118249 AS exit_code; LEAVE MyProc;
    END IF;
    IF myreminded IS NOT NULL AND myreminded > UTC_TIMESTAMP() - INTERVAL 6 HOUR THEN
        ROLLBACK;
        SELECT 118260 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteRemindApply`(_VoteID, _UserID, mypeople);
    COMMIT;
    SELECT 'reminded' AS _set, v.`VoteID`, DATE_FORMAT(v.`RemindedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `RemindedAt` FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    SELECT 'alerts' AS _set, a.`NotificationID`, a.`UserID`, a.`Type`, a.`RefID`, a.`Message`, a.`Push` FROM `tmpVoteTickAlerts` a;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
