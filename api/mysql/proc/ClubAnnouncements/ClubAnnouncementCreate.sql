USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementCreate`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementCreate`(
    IN _UserID     INT UNSIGNED,
    IN _ClubID     INT UNSIGNED,
    IN _Title      VARCHAR(120),     -- the API checked 3..120 / 1..5000 characters
    IN _Body       TEXT,
    IN _Scope      VARCHAR(10),      -- club | sections | groups
    IN _SectionIDs JSON,
    IN _GroupIDs   JSON,
    IN _ToParents  TINYINT UNSIGNED,
    IN _ToPlayers  TINYINT UNSIGNED,
    IN _ToCoaches  TINYINT UNSIGNED,
    IN _ToBoard    TINYINT UNSIGNED,
    IN _Important  TINYINT UNSIGNED,
    IN _Files      JSON,             -- [{ Key, Name, Mime, Size }] already stored by the API (announcements/<ClubID>/…)
    IN _Apply      TINYINT UNSIGNED  -- 0 = THE PREVIEW (counts only, writes nothing, any club status), 1 = SEND
)
MyProc:BEGIN
    -- WRITE AND SEND AN ANNOUNCEMENT (PLAN §4.10 steps 1-2; task 19). ClubAnnouncementWriteCheck decides who may write to whom
    -- (117001 / 117851 / 117852 / 117853; when sending also ClubWriteCheck and ClubSendCheck 'parents': NOTHING IN SETUP,
    -- 117009); ClubAnnouncementAudienceFill decides who it reaches and how (the ONE audience rule). No audience at all is
    -- 117854; an audience with nobody in it is 117855.
    --   _Apply 0: 'preview' { People, Parents, Helpers, Players, Coaches, Board, Contacts, Push, Mails, MailOff, NoEmail, SendCode }
    --             -- what the picker shows before "Pošalji"; nothing is written. SendCode = what sending would answer NOW
    --             (0, or 117009 in setup, 117003 / 117004): the API checks it BEFORE it stores any attachment.
    --   _Apply 1: ONE TRANSACTION -- the announcement, its targets and files, a ClubAnnouncementRecipients row per person (the
    --             push flag, the mail queued / off / noEmail), and an alert `announcement` per account ('NK Primjer: <title>',
    --             '❗ ' first when important). The API pushes the 'alerts' whose Push is 1, puts every one on the socket, and
    --             kicks the mail worker (announcement-mails), which sends the queued mails -- never here.
    -- Sets: announcement { AnnouncementID, ClubID, … }, alerts [{ NotificationID, UserID, Type, RefID, Message, Push }],
    --       counts (as 'preview').
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE myrole, myrole2 VARCHAR(12) DEFAULT '';
    DECLARE myid, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE myimportant TINYINT UNSIGNED DEFAULT IF(IFNULL(_Important, 0) = 1, 1, 0);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubAnnouncementCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117869 AS exit_code;
    END;
    CALL `ClubAnnouncementWriteCheck`(_UserID, _ClubID, _Scope, _SectionIDs, _GroupIDs, _ToBoard, IF(IFNULL(_Apply, 0) = 1, 1, 0), mycode, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ToParents, 0) + IFNULL(_ToPlayers, 0) + IFNULL(_ToCoaches, 0) + IFNULL(_ToBoard, 0) = 0 THEN
        SELECT 117854 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAnnouncementAudienceFill`(_ClubID, _UserID, _Scope, _SectionIDs, _GroupIDs, _ToParents, _ToPlayers, _ToCoaches, _ToBoard, myimportant);
    IF IFNULL(_Apply, 0) = 0 THEN
        CALL `ClubAnnouncementWriteCheck`(_UserID, _ClubID, _Scope, _SectionIDs, _GroupIDs, _ToBoard, 1, mysendcode, myrole2);
        SELECT 'preview' AS _set, COUNT(*) AS `People`,
               CAST(IFNULL(SUM(FIND_IN_SET('parent', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Parents`,
               CAST(IFNULL(SUM(FIND_IN_SET('helper', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Helpers`,
               CAST(IFNULL(SUM(FIND_IN_SET('player', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Players`,
               CAST(IFNULL(SUM(FIND_IN_SET('coach', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Coaches`,
               CAST(IFNULL(SUM(FIND_IN_SET('board', a.`Kinds`) > 0), 0) AS UNSIGNED) AS `Board`,
               CAST(IFNULL(SUM(a.`ContactID` > 0), 0) AS UNSIGNED) AS `Contacts`,
               CAST(IFNULL(SUM(a.`Push` = 1), 0) AS UNSIGNED) AS `Push`,
               CAST(IFNULL(SUM(a.`MailState` = 'queued'), 0) AS UNSIGNED) AS `Mails`,
               CAST(IFNULL(SUM(a.`MailState` = 'off'), 0) AS UNSIGNED) AS `MailOff`,
               CAST(IFNULL(SUM(a.`MailState` = 'noEmail'), 0) AS UNSIGNED) AS `NoEmail`, mysendcode AS `SendCode`
            FROM `tmpAnnAudience` a;
        SELECT 0 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `tmpAnnAudience`) THEN
        SELECT 117855 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    INSERT INTO `ClubAnnouncements` (`ClubID`, `AuthorUserID`, `AuthorName`, `AuthorRole`, `Title`, `Body`, `Scope`, `ToParents`, `ToPlayers`,
                                     `ToCoaches`, `ToBoard`, `IsImportant`, `RecipientCount`)
        VALUES (_ClubID, _UserID, IFNULL(myname, ''), myrole, TRIM(_Title), _Body, _Scope, IFNULL(_ToParents, 0), IFNULL(_ToPlayers, 0),
                IFNULL(_ToCoaches, 0), IFNULL(_ToBoard, 0), myimportant, (SELECT COUNT(*) FROM `tmpAnnAudience`));
    SET myid = LAST_INSERT_ID();
    IF _Scope = 'sections' THEN
        INSERT IGNORE INTO `ClubAnnouncementTargets` (`AnnouncementID`, `Kind`, `RefID`)
            SELECT myid, 'section', j.`id` FROM JSON_TABLE(IFNULL(_SectionIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    ELSEIF _Scope = 'groups' THEN
        INSERT IGNORE INTO `ClubAnnouncementTargets` (`AnnouncementID`, `Kind`, `RefID`)
            SELECT myid, 'group', j.`id` FROM JSON_TABLE(IFNULL(_GroupIDs, JSON_ARRAY()), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    END IF;
    INSERT INTO `ClubAnnouncementFiles` (`AnnouncementID`, `S3Key`, `FileName`, `MimeType`, `SizeBytes`, `SortOrder`)
        SELECT myid, j.`k`, LEFT(IFNULL(j.`n`, ''), 160), LEFT(IFNULL(j.`m`, 'application/octet-stream'), 80), IFNULL(j.`s`, 0), j.`ord`
        FROM JSON_TABLE(IFNULL(_Files, JSON_ARRAY()), '$[*]' COLUMNS (`ord` FOR ORDINALITY, `k` VARCHAR(255) PATH '$.Key',
                        `n` VARCHAR(160) PATH '$.Name', `m` VARCHAR(80) PATH '$.Mime', `s` INT UNSIGNED PATH '$.Size')) j
        WHERE IFNULL(j.`k`, '') <> '';
    INSERT INTO `ClubAnnouncementRecipients` (`AnnouncementID`, `UserID`, `ContactID`, `Kinds`, `Via`, `Push`, `MailState`)
        SELECT myid, NULLIF(a.`UserID`, 0), NULLIF(a.`ContactID`, 0), a.`Kinds`, a.`Via`, a.`Push`, a.`MailState`
        FROM `tmpAnnAudience` a;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT a.`UserID`, _UserID, 'announcement', myid,
               LEFT(CONCAT(IFNULL(myclubname, ''), ': ', IF(myimportant = 1, '❗ ', ''), TRIM(_Title)), 255)
        FROM `tmpAnnAudience` a WHERE a.`UserID` > 0;
    COMMIT;
    SELECT 'announcement' AS _set, x.`AnnouncementID`, x.`ClubID`, x.`Title`, x.`Scope`, x.`IsImportant`, x.`RecipientCount`, x.`AuthorRole`,
           x.`SentAt`
        FROM `ClubAnnouncements` x WHERE x.`AnnouncementID` = myid;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(a.`Push`, 0) AS `Push`
        FROM `Notifications` n
        LEFT JOIN `tmpAnnAudience` a ON a.`UserID` = n.`UserID` AND a.`ContactID` = 0
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'announcement' AND n.`RefID` = myid;
    SELECT 'counts' AS _set, COUNT(*) AS `People`,
           CAST(IFNULL(SUM(a.`Push` = 1), 0) AS UNSIGNED) AS `Push`,
           CAST(IFNULL(SUM(a.`MailState` = 'queued'), 0) AS UNSIGNED) AS `Mails`,
           CAST(IFNULL(SUM(a.`MailState` = 'off'), 0) AS UNSIGNED) AS `MailOff`,
           CAST(IFNULL(SUM(a.`MailState` = 'noEmail'), 0) AS UNSIGNED) AS `NoEmail`,
           CAST(IFNULL(SUM(a.`ContactID` > 0), 0) AS UNSIGNED) AS `Contacts`
        FROM `tmpAnnAudience` a;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
