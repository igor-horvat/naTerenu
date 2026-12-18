USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPollCreate`;
DELIMITER $$
CREATE PROCEDURE `ClubPollCreate`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Question    VARCHAR(300),     -- the API checked 3..300 characters, one line
    IN _Options     JSON,             -- ["label", ...]: 2..10, each 1..120 characters, no two alike
    IN _Multiple    TINYINT UNSIGNED, -- 1 = several answers may be ticked
    IN _Anonymous   TINYINT UNSIGNED, -- 1 = no link from an account to its choice is stored
    IN _ResultsWhen VARCHAR(10),      -- answered | closed
    IN _ClosesAt    DATETIME,         -- a UTC instant: after now, at most 91 days ahead
    IN _Scope       VARCHAR(10),      -- club | sections | groups
    IN _SectionIDs  JSON,
    IN _GroupIDs    JSON,
    IN _ToParents   TINYINT UNSIGNED,
    IN _ToPlayers   TINYINT UNSIGNED,
    IN _ToCoaches   TINYINT UNSIGNED,
    IN _ToBoard     TINYINT UNSIGNED,
    IN _Apply       TINYINT UNSIGNED  -- 0 = THE PREVIEW (counts only, writes nothing, any club status), 1 = ASK
)
MyProc:BEGIN
    -- ASK A POLL (anketa; PLAN §4.15 "Polls" steps 1-3, §9 question 27; task 24). PollWriteCheck decides who may ask whom (117001 /
    -- 117961 / 117962 / 117963; when asking also ClubWriteCheck and ClubSendCheck 'parents': NOTHING IN SETUP, 117009);
    -- PollAudienceFill decides who it reaches (the announcements' audience without helpers and typed contacts: ONE ROW PER ACCOUNT).
    -- No audience at all = 117964; nobody in it = 117965; the options = 117972; the closing time = 117971.
    --   _Apply 0: 'preview' { People, Parents, Players, Coaches, Board, HelpersLeftOut, Push, SendCode } -- nothing is written.
    --   _Apply 1: ONE TRANSACTION -- the poll, its targets and options, a PollRecipients row per account (fixed now), and an alert
    --             `poll` per account in its language, THE ADVISORY NOTICE FIRST so it is never cut: 'Anketa: savjetodavno, nije
    --             odluka kluba · NK Primjer: <question>'. The API pushes the alerts whose Push is 1 and puts every one on the socket.
    -- Sets: poll { PollID, ClubID, Question, Anonymous, ClosesAt, RecipientCount }, alerts [{ NotificationID, UserID, Type, RefID,
    --       Message, Push }], counts { People, Push }.
    DECLARE mycode, mysendcode, myn, mygood INT DEFAULT 0;
    DECLARE myrole, myrole2 VARCHAR(12) DEFAULT '';
    DECLARE myid, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubPollCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117975 AS exit_code;
    END;
    CALL `PollWriteCheck`(_UserID, _ClubID, _Scope, _SectionIDs, _GroupIDs, _ToBoard, IF(IFNULL(_Apply, 0) = 1, 1, 0), mycode, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ToParents, 0) + IFNULL(_ToPlayers, 0) + IFNULL(_ToCoaches, 0) + IFNULL(_ToBoard, 0) = 0 THEN
        SELECT 117964 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 1 THEN
        -- the options: 2..10, each 1..120 characters once trimmed, no two alike (pollRules.ts optionsOk is the twin)
        SET myn = IFNULL(JSON_LENGTH(_Options), 0);
        SELECT COUNT(*), COUNT(DISTINCT LOWER(TRIM(j.`l`))) INTO mygood, mycode
            FROM JSON_TABLE(IFNULL(_Options, JSON_ARRAY()), '$[*]' COLUMNS (`l` VARCHAR(500) PATH '$')) j
            WHERE CHAR_LENGTH(TRIM(IFNULL(j.`l`, ''))) BETWEEN 1 AND 120;
        IF myn < 2 OR myn > 10 OR mygood <> myn OR mycode <> myn THEN
            SELECT 117972 AS exit_code; LEAVE MyProc;
        END IF;
        SET mycode = 0;
        IF _ClosesAt IS NULL OR _ClosesAt <= UTC_TIMESTAMP() OR _ClosesAt > UTC_TIMESTAMP() + INTERVAL 91 DAY THEN
            SELECT 117971 AS exit_code; LEAVE MyProc;
        END IF;
        IF IFNULL(_ResultsWhen, '') NOT IN ('answered', 'closed') OR CHAR_LENGTH(TRIM(IFNULL(_Question, ''))) < 3 THEN
            SELECT 117972 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `PollAudienceFill`(_ClubID, _UserID, _Scope, _SectionIDs, _GroupIDs, _ToParents, _ToPlayers, _ToCoaches, _ToBoard);
    IF IFNULL(_Apply, 0) = 0 THEN
        CALL `PollWriteCheck`(_UserID, _ClubID, _Scope, _SectionIDs, _GroupIDs, _ToBoard, 1, mysendcode, myrole2);
        SELECT 'preview' AS _set, COUNT(*) AS `People`,
               CAST(IFNULL(SUM(FIND_IN_SET('parent', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Parents`,
               CAST(IFNULL(SUM(FIND_IN_SET('player', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Players`,
               CAST(IFNULL(SUM(FIND_IN_SET('coach', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Coaches`,
               CAST(IFNULL(SUM(FIND_IN_SET('board', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Board`,
               CAST(IFNULL(@pollHelpersLeftOut, 0) AS UNSIGNED) AS `HelpersLeftOut`,
               CAST(IFNULL(SUM(a.`Push` = 1), 0) AS UNSIGNED) AS `Push`, mysendcode AS `SendCode`
            FROM `tmpPollAudience` a;
        SELECT 0 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `tmpPollAudience`) THEN
        SELECT 117965 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    INSERT INTO `Polls` (`ClubID`, `AuthorUserID`, `AuthorName`, `AuthorRole`, `Question`, `Scope`, `ToParents`, `ToPlayers`, `ToCoaches`,
                         `ToBoard`, `Multiple`, `Anonymous`, `ResultsWhen`, `ClosesAt`, `RecipientCount`, `CreatedAt`)
        VALUES (_ClubID, _UserID, IFNULL(myname, ''), myrole, TRIM(_Question), _Scope, IFNULL(_ToParents, 0), IFNULL(_ToPlayers, 0),
                IFNULL(_ToCoaches, 0), IFNULL(_ToBoard, 0), IF(IFNULL(_Multiple, 0) = 1, 1, 0), IF(IFNULL(_Anonymous, 0) = 1, 1, 0),
                _ResultsWhen, _ClosesAt, (SELECT COUNT(*) FROM `tmpPollAudience`), UTC_TIMESTAMP());
    SET myid = LAST_INSERT_ID();
    IF _Scope = 'sections' THEN
        INSERT IGNORE INTO `PollTargets` (`PollID`, `Kind`, `RefID`)
            SELECT myid, 'section', j.`id` FROM JSON_TABLE(IFNULL(_SectionIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    ELSEIF _Scope = 'groups' THEN
        INSERT IGNORE INTO `PollTargets` (`PollID`, `Kind`, `RefID`)
            SELECT myid, 'group', j.`id` FROM JSON_TABLE(IFNULL(_GroupIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    END IF;
    INSERT INTO `PollOptions` (`PollID`, `Sort`, `Label`)
        SELECT myid, j.`ord`, LEFT(TRIM(j.`l`), 120)
        FROM JSON_TABLE(_Options, '$[*]' COLUMNS (`ord` FOR ORDINALITY, `l` VARCHAR(500) PATH '$')) j;
    INSERT INTO `PollRecipients` (`PollID`, `UserID`, `Kinds`, `Via`, `Push`)
        SELECT myid, a.`UserID`, a.`Kinds`, a.`Via`, a.`Push` FROM `tmpPollAudience` a;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT a.`UserID`, _UserID, 'poll', myid,
               LEFT(CONCAT(IF(a.`LangID` = 1, 'Poll: advisory, not a decision of the club', 'Anketa: savjetodavno, nije odluka kluba'),
                           ' · ', IFNULL(myclubname, ''), ': ', TRIM(_Question)), 255)
        FROM `tmpPollAudience` a;
    COMMIT;
    SELECT 'poll' AS _set, p.`PollID`, p.`ClubID`, p.`Question`, p.`Anonymous`, p.`Multiple`, p.`ResultsWhen`,
           DATE_FORMAT(p.`ClosesAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosesAt`, p.`RecipientCount`, p.`AuthorRole`
        FROM `Polls` p WHERE p.`PollID` = myid;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(a.`Push`, 0) AS `Push`
        FROM `Notifications` n
        LEFT JOIN `tmpPollAudience` a ON a.`UserID` = n.`UserID`
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'poll' AND n.`RefID` = myid;
    SELECT 'counts' AS _set, COUNT(*) AS `People`, CAST(IFNULL(SUM(a.`Push` = 1), 0) AS UNSIGNED) AS `Push`
        FROM `tmpPollAudience` a;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
