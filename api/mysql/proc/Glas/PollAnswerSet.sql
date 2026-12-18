USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PollAnswerSet`;
DELIMITER $$
CREATE PROCEDURE `PollAnswerSet`(
    IN _UserID    INT UNSIGNED,
    IN _PollID    INT UNSIGNED,
    IN _OptionIDs JSON             -- [OptionID, ...]: one for a single-answer poll, one or more for a multiple one
)
MyProc:BEGIN
    -- ANSWER A POLL -- THE ONE WRITER of PollRecipients.AnsweredAt, PollOptions.Votes and PollAnswers (PLAN §4.15 "Polls" step 2,
    -- §9 question 27; task 24). ONE ANSWER PER ACCOUNT: the caller's PollRecipients row (one per account, also for a guardian of
    -- several children in the audience) is LOCKED (FOR UPDATE) and its AnsweredAt set once -- a second answer, also one sent in
    -- parallel, finds it set: 117969. An answer is final (no change, no withdrawal).
    --   not a recipient (a helper, a stranger, the author): 117966 (a 403); closed: 117968; the club paused / closed: 117004 / 117003;
    --   the options: at least one, every one of THIS poll, exactly one when the poll is single-answer: 117970.
    -- WHAT IS STORED: +1 on each chosen option's tally (Votes), AnsweredAt on the caller's row and -- FOR A NAMED POLL ONLY -- a
    -- PollAnswers row per chosen option with the caller's id and name. AN ANONYMOUS POLL WRITES NO PollAnswers ROW: no column
    -- anywhere links the account to its choice (glas.spec.ts reads this proc; glas.db.spec.ts checks the tables).
    -- Nothing here is logged with the choice (no request body is logged; the alert of the poll is marked read).
    -- Sets: answer { PollID, ClubID, AuthorUserID, Answered }, alertsRead.
    DECLARE myclub, myrecipient, myauthor INT UNSIGNED DEFAULT 0;
    DECLARE myanon, mymulti, myclosed TINYINT UNSIGNED DEFAULT 0;
    DECLARE myansweredat DATETIME DEFAULT NULL;
    DECLARE myn, mygood, mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('PollAnswerSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117975 AS exit_code;
    END;
    SELECT p.`ClubID`, p.`Anonymous`, p.`Multiple`, IFNULL(p.`AuthorUserID`, 0) INTO myclub, myanon, mymulti, myauthor
        FROM `Polls` p WHERE p.`PollID` = _PollID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SELECT 117966 AS exit_code; LEAVE MyProc;
    END IF;
    -- the options, before anything is locked
    SET myn = IFNULL(JSON_LENGTH(_OptionIDs), 0);
    SELECT COUNT(DISTINCT o.`OptionID`) INTO mygood
        FROM JSON_TABLE(IFNULL(_OptionIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
        INNER JOIN `PollOptions` o ON o.`OptionID` = j.`id` AND o.`PollID` = _PollID;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;

    START TRANSACTION;
    SELECT r.`RecipientID`, r.`AnsweredAt` INTO myrecipient, myansweredat
        FROM `PollRecipients` r WHERE r.`PollID` = _PollID AND r.`UserID` = _UserID LIMIT 1 FOR UPDATE;
    IF IFNULL(myrecipient, 0) = 0 THEN
        ROLLBACK; SELECT 117966 AS exit_code; LEAVE MyProc;
    END IF;
    IF myansweredat IS NOT NULL THEN
        ROLLBACK; SELECT 117969 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IF(p.`ClosedAt` IS NOT NULL OR p.`ClosesAt` <= UTC_TIMESTAMP(), 1, 0) INTO myclosed FROM `Polls` p WHERE p.`PollID` = _PollID;
    IF myclosed = 1 THEN
        ROLLBACK; SELECT 117968 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        ROLLBACK; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myn = 0 OR mygood <> myn OR (mymulti = 0 AND myn <> 1) THEN
        ROLLBACK; SELECT 117970 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `PollOptions` o
        SET o.`Votes` = o.`Votes` + 1
        WHERE o.`PollID` = _PollID
          AND o.`OptionID` IN (SELECT j.`id` FROM JSON_TABLE(_OptionIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j);
    IF myanon = 0 THEN
        INSERT INTO `PollAnswers` (`PollID`, `OptionID`, `UserID`, `Name`)
            SELECT DISTINCT _PollID, o.`OptionID`, _UserID, IFNULL(myname, '')
            FROM JSON_TABLE(_OptionIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            INNER JOIN `PollOptions` o ON o.`OptionID` = j.`id` AND o.`PollID` = _PollID;
    END IF;
    UPDATE `PollRecipients` r SET r.`AnsweredAt` = UTC_TIMESTAMP() WHERE r.`RecipientID` = myrecipient;
    DROP TEMPORARY TABLE IF EXISTS `tmpPollAlertsRead`;
    CREATE TEMPORARY TABLE `tmpPollAlertsRead` (`NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpPollAlertsRead` (`NotificationID`)
        SELECT n.`NotificationID` FROM `Notifications` n
        WHERE n.`UserID` = _UserID AND n.`Type` = 'poll' AND n.`RefID` = _PollID AND n.`IsRead` = 0 AND n.`IsDeleted` = 0;
    UPDATE `Notifications` n INNER JOIN `tmpPollAlertsRead` t ON t.`NotificationID` = n.`NotificationID` SET n.`IsRead` = 1;
    COMMIT;
    SELECT 'answer' AS _set, _PollID AS `PollID`, myclub AS `ClubID`, myauthor AS `AuthorUserID`,
           (SELECT COUNT(r.`AnsweredAt`) FROM `PollRecipients` r WHERE r.`PollID` = _PollID) AS `Answered`;
    SELECT 'alertsRead' AS _set, t.`NotificationID` FROM `tmpPollAlertsRead` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpPollAlertsRead`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
