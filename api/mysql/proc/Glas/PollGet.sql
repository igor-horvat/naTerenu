USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PollGet`;
DELIMITER $$
CREATE PROCEDURE `PollGet`(
    IN _UserID INT UNSIGNED,
    IN _PollID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE POLL (task 24; PLAN §4.15 "Polls"): for a recipient or a manager (PollAccess; anybody else 117966, a 403).
    -- THE RESULTS (pollRules.ts resultsVisible is the twin): a manager always; a recipient when the poll is closed, or -- when it
    -- says "after answering" -- once they have answered. Until then each option's Votes is NULL.
    -- WHO CHOSE WHAT ('people'): a MANAGER of a NAMED poll only -- every recipient (also who has not answered yet) with the name,
    -- kinds, through which children, AnsweredAt and the options chosen; never a contact. AN ANONYMOUS POLL HAS NO SUCH SET: nothing
    -- links an account to an option (PollAnswers has no row of it), and not even the list of who answered is given (with the
    -- counts it would tell who chose what in a small group).
    -- Opening it marks the caller's `poll` alert of it read ('alertsRead').
    -- Sets: poll, targets, options, my { IsRecipient, IsManager, AnsweredAt, CanAnswer, AnswerCode, ResultsVisible, MyOptionIDs
    --       (a named poll; '' when anonymous: not stored), Kinds, Via }, counts { Recipients, Answered }, people?, alertsRead.
    DECLARE myclub, myanswered INT UNSIGNED DEFAULT 0;
    DECLARE myrec, mymgr, myclosed, myanon, myvisible, mycan TINYINT UNSIGNED DEFAULT 0;
    DECLARE mywhen VARCHAR(10) DEFAULT 'answered';
    DECLARE myansweredat DATETIME DEFAULT NULL;
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `PollAccess`(_UserID, _PollID, myclub, myrec, mymgr, myclosed);
    IF myclub = 0 OR (myrec = 0 AND mymgr = 0) THEN
        SELECT 117966 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT p.`Anonymous`, p.`ResultsWhen` INTO myanon, mywhen FROM `Polls` p WHERE p.`PollID` = _PollID;
    IF myrec = 1 THEN
        SELECT r.`AnsweredAt` INTO myansweredat FROM `PollRecipients` r WHERE r.`PollID` = _PollID AND r.`UserID` = _UserID LIMIT 1;
    END IF;
    SET myvisible = IF(mymgr = 1 OR myclosed = 1 OR (mywhen = 'answered' AND myansweredat IS NOT NULL), 1, 0);
    -- may the caller answer now? (PollAnswerSet decides again, under the row's lock)
    IF myrec = 0 THEN
        SET mycode = 117966;
    ELSEIF myansweredat IS NOT NULL THEN
        SET mycode = 117969;
    ELSEIF myclosed = 1 THEN
        SET mycode = 117968;
    ELSE
        CALL `ClubWriteCheck`(myclub, mycode);
    END IF;
    SET mycan = IF(mycode = 0, 1, 0);
    SELECT COUNT(r.`AnsweredAt`) INTO myanswered FROM `PollRecipients` r WHERE r.`PollID` = _PollID;

    SELECT 'poll' AS _set, p.`PollID`, p.`ClubID`, c.`ShortName` AS `ClubName`, p.`Question`, p.`Scope`, p.`ToParents`, p.`ToPlayers`,
           p.`ToCoaches`, p.`ToBoard`, p.`Multiple`, p.`Anonymous`, p.`ResultsWhen`,
           DATE_FORMAT(p.`ClosesAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosesAt`, DATE_FORMAT(p.`ClosedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosedAt`,
           p.`ClosedByName`, myclosed AS `IsClosed`, DATE_FORMAT(p.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`,
           p.`AuthorName`, p.`AuthorRole`, p.`RecipientCount`,
           (SELECT COUNT(*) FROM `Decisions` d WHERE d.`PollID` = p.`PollID`) AS `Decisions`
        FROM `Polls` p INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID`
        WHERE p.`PollID` = _PollID;
    SELECT 'targets' AS _set, t.`Kind`, t.`RefID`,
           IF(t.`Kind` = 'group', (SELECT g.`Name` FROM `ClubGroups` g WHERE g.`GroupID` = t.`RefID`),
              (SELECT s.`Sport` FROM `Sections` s WHERE s.`SectionID` = t.`RefID`)) AS `Name`
        FROM `PollTargets` t WHERE t.`PollID` = _PollID ORDER BY t.`Kind`, t.`RefID`;
    SELECT 'options' AS _set, o.`OptionID`, o.`Sort`, o.`Label`, IF(myvisible = 1, o.`Votes`, NULL) AS `Votes`
        FROM `PollOptions` o WHERE o.`PollID` = _PollID ORDER BY o.`Sort`, o.`OptionID`;
    SELECT 'my' AS _set, myrec AS `IsRecipient`, mymgr AS `IsManager`,
           DATE_FORMAT(myansweredat, '%Y-%m-%dT%H:%i:%sZ') AS `AnsweredAt`, mycan AS `CanAnswer`, mycode AS `AnswerCode`,
           myvisible AS `ResultsVisible`,
           IF(myanon = 1, '', IFNULL((SELECT GROUP_CONCAT(a.`OptionID` ORDER BY a.`OptionID` SEPARATOR ',') FROM `PollAnswers` a
                                      WHERE a.`PollID` = _PollID AND a.`UserID` = _UserID), '')) AS `MyOptionIDs`,
           IFNULL((SELECT r.`Kinds` FROM `PollRecipients` r WHERE r.`PollID` = _PollID AND r.`UserID` = _UserID), '') AS `Kinds`,
           (SELECT r.`Via` FROM `PollRecipients` r WHERE r.`PollID` = _PollID AND r.`UserID` = _UserID) AS `Via`;
    SELECT 'counts' AS _set, p.`RecipientCount` AS `Recipients`, myanswered AS `Answered`
        FROM `Polls` p WHERE p.`PollID` = _PollID;
    IF mymgr = 1 AND myanon = 0 THEN
        SELECT 'people' AS _set, r.`RecipientID`, LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) AS `Name`, r.`Kinds`, r.`Via`,
               DATE_FORMAT(r.`AnsweredAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AnsweredAt`,
               IFNULL((SELECT GROUP_CONCAT(a.`OptionID` ORDER BY a.`OptionID` SEPARATOR ',') FROM `PollAnswers` a
                       WHERE a.`PollID` = _PollID AND a.`UserID` = r.`UserID`), '') AS `OptionIDs`
            FROM `PollRecipients` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
            WHERE r.`PollID` = _PollID
            ORDER BY r.`AnsweredAt` IS NULL, u.`Surname`, u.`Name`;
    END IF;
    -- opening it reads its alert
    DROP TEMPORARY TABLE IF EXISTS `tmpPollAlertsRead`;
    CREATE TEMPORARY TABLE `tmpPollAlertsRead` (`NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    IF myrec = 1 THEN
        INSERT INTO `tmpPollAlertsRead` (`NotificationID`)
            SELECT n.`NotificationID` FROM `Notifications` n
            WHERE n.`UserID` = _UserID AND n.`Type` = 'poll' AND n.`RefID` = _PollID AND n.`IsRead` = 0 AND n.`IsDeleted` = 0;
        UPDATE `Notifications` n INNER JOIN `tmpPollAlertsRead` t ON t.`NotificationID` = n.`NotificationID` SET n.`IsRead` = 1;
    END IF;
    SELECT 'alertsRead' AS _set, t.`NotificationID` FROM `tmpPollAlertsRead` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpPollAlertsRead`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
