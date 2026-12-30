USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyCreate`;
DELIMITER $$
CREATE PROCEDURE `AssemblyCreate`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _Body      VARCHAR(12),        -- assembly | board | supervisory
    IN _Title     VARCHAR(200),       -- "Redovna sjednica Skupštine" (3..200; the API checked it: 42269)
    IN _Regular   TINYINT UNSIGNED,   -- 1 = the regular (annual) assembly: its minutes go to the county office
    IN _Place     VARCHAR(200),       -- the room (2..200)
    IN _StartsAt  DATETIME,           -- the session's start (UTC): after now + the statute's notice, at most 180 days ahead
    IN _Remote    TINYINT UNSIGNED,   -- 1 = members may also take part online (only where the statute's body says so)
    IN _OnlineUrl VARCHAR(300),       -- the meeting's link (needed with _Remote 1)
    IN _Items     JSON,               -- the agenda, 1..30: [{ Title, Text, Decides, TypeCode, Kind, Seats, Options: ["..."], Represents }]
    IN _RepeatOf  INT UNSIGNED,       -- 0, or the postponed session this one repeats
    IN _Apply     TINYINT UNSIGNED    -- 0 = THE PREVIEW (writes nothing), 1 = CALL THE SESSION
)
MyProc:BEGIN
    -- CALL A SESSION OF A BODY WITH ITS AGENDA (task 82; PLAN §4.27 step 1): the invitation with its notice period. The president or
    -- the secretary (VoteBoardAccess, then 118226). THE CLUB'S CONFIRMED STATUTE decides (none: 118227; the body missing: 118228): the
    -- body's quorum, notice period (the start at least that many days after the call: 118246; else 118230), whether members may take
    -- part from a distance (StatuteBodies.Remote: 118271 without it or without a link), the body's tie and wait rules, and the club's
    -- proxies (ClubStatutes.ProxiesAllowed, ProxyLimit) -- ALL COPIED onto the session (Assemblies). Every agenda item that is voted
    -- (Decides 1) names a decision type the statute gives THIS body (StatuteDecisionTypes: its majority, secrecy and article are
    -- copied onto the item) and a shape as a vote's proposal (yes_no; a choice of 2..30; an election of 1..30 candidates for 1..that
    -- many seats); an item that is not voted is a report or a discussion: 118293 otherwise (1..30 items, a title of 3..200, a text of
    -- at most 5000 characters). _RepeatOf names a postponed session of the same body (118297).
    --   _Apply 0: 'preview' { StatuteID, Version, Reference, Body, Quorum, QuorumArticle, NoticeDays, NoticeArticle, EarliestStart,
    --             Remote, RemoteArticle, ProxiesAllowed, ProxyLimit, ProxiesArticle, TieRule, TieArticle, WaitMinutes, WaitQuorum,
    --             WaitArticle, RollDate, RollSize, Eligible, SendCode }, 'types' (the body's decision types), 'reasons', 'roll'.
    --   _Apply 1: ClubWriteCheck and ClubSendCheck 'parents' (nothing in setup: 117009), at least one member with the right (118229);
    --             ONE TRANSACTION: the number of the year (VoteNumberNext), the session's Votes row (Mode 'session', Binding 1, no end:
    --             it takes no ballot of its own), THE ROLL FROZEN on the call day (VoteRollFill, as a vote's), the session and its
    --             agenda, the chain's `called` event (the rules, the agenda, the roll), an alert `vote_called` per account in its
    --             language (the roll's own accounts and the full guardians of a member under 18; never the caller).
    -- Sets: vote { VoteID, ClubID, Year, No, Title, StartsAt, RollSize, RollEligible }, alerts, counts { People, Push }.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystat, myid, mylastnotif, myno INT UNSIGNED DEFAULT 0;
    DECLARE myversion SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myref VARCHAR(120) DEFAULT '';
    DECLARE myquorum VARCHAR(12) DEFAULT '';
    DECLARE myqart, mynart, myrart, mytart, mywart, mypart VARCHAR(30) DEFAULT '';
    DECLARE mynotice TINYINT UNSIGNED DEFAULT 0;
    DECLARE myremote, myproxies, mylimit TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytie VARCHAR(12) DEFAULT 'not_adopted';
    DECLARE mywaitmin SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mywaitq VARCHAR(6) DEFAULT 'none';
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE mysize, myeligible, mybad INT DEFAULT 0;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mycontent, mypayload MEDIUMTEXT DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mywhen VARCHAR(20) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `VoteBoardAccess`(_UserID, _ClubID, mycode, mystatus, mypres, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118226 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, 'parents', mysendcode);
    IF IFNULL(_Apply, 0) = 1 THEN
        CALL `ClubFeatureWriteCheck`(_ClubID, 'votes', mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        IF mysendcode <> 0 THEN
            SELECT mysendcode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF IFNULL(_Body, '') NOT IN ('assembly', 'board', 'supervisory') THEN
        SELECT 118228 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(s.`StatuteID`), 0) INTO mystat FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID AND s.`Status` = 'confirmed';
    IF mystat = 0 THEN
        SELECT 118227 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT s.`Version`, s.`Reference`, s.`ProxiesAllowed`, s.`ProxyLimit`, s.`ProxiesArticle`
        INTO myversion, myref, myproxies, mylimit, mypart
        FROM `ClubStatutes` s WHERE s.`StatuteID` = mystat;
    SELECT b.`Quorum`, b.`QuorumArticle`, b.`NoticeDays`, b.`NoticeArticle`, b.`Remote`, b.`RemoteArticle`, b.`TieRule`, b.`TieArticle`,
           b.`WaitMinutes`, b.`WaitQuorum`, b.`WaitArticle`
        INTO myquorum, myqart, mynotice, mynart, myremote, myrart, mytie, mytart, mywaitmin, mywaitq, mywart
        FROM `StatuteBodies` b WHERE b.`StatuteID` = mystat AND b.`Body` = _Body LIMIT 1;
    IF IFNULL(myquorum, '') = '' THEN
        SELECT 118228 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 1 THEN
        IF CHAR_LENGTH(TRIM(IFNULL(_Title, ''))) < 3 OR CHAR_LENGTH(TRIM(IFNULL(_Place, ''))) < 2 THEN
            SELECT 118293 AS exit_code; LEAVE MyProc;
        END IF;
        IF _StartsAt IS NULL OR _StartsAt <= UTC_TIMESTAMP() OR _StartsAt > UTC_TIMESTAMP() + INTERVAL 180 DAY THEN
            SELECT 118230 AS exit_code; LEAVE MyProc;
        END IF;
        IF _StartsAt < UTC_TIMESTAMP() + INTERVAL IFNULL(mynotice, 0) DAY THEN
            SELECT 118246 AS exit_code; LEAVE MyProc;
        END IF;
        IF IFNULL(_Remote, 0) = 1 AND (myremote = 0 OR CHAR_LENGTH(TRIM(IFNULL(_OnlineUrl, ''))) < 10) THEN
            SELECT 118271 AS exit_code; LEAVE MyProc;
        END IF;
        IF IFNULL(_RepeatOf, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = _RepeatOf AND v.`ClubID` = _ClubID
                                                   AND v.`Mode` = 'session' AND v.`Status` = 'postponed' AND v.`Body` = _Body) THEN
            SELECT 118297 AS exit_code; LEAVE MyProc;
        END IF;
        IF _Items IS NULL OR JSON_TYPE(_Items) <> 'ARRAY' OR JSON_LENGTH(_Items) < 1 OR JSON_LENGTH(_Items) > 30 THEN
            SELECT 118293 AS exit_code; LEAVE MyProc;
        END IF;
        DROP TEMPORARY TABLE IF EXISTS `tmpAsmItems`;
        CREATE TEMPORARY TABLE `tmpAsmItems` (
            `Seq`        tinyint(3) UNSIGNED NOT NULL PRIMARY KEY,
            `Title`      varchar(400) COLLATE utf8mb4_unicode_ci NULL,
            `Txt`        mediumtext COLLATE utf8mb4_unicode_ci NULL,
            `Decides`    int NULL,
            `TypeCode`   varchar(20) COLLATE utf8mb4_unicode_ci NULL,
            `Kind`       varchar(20) COLLATE utf8mb4_unicode_ci NULL,
            `Seats`      int NULL,
            `Opts`       json NULL,
            `Represents` int NULL,
            `NOpt`       int NOT NULL DEFAULT 0,
            `BadOpt`     int NOT NULL DEFAULT 0,
            `Majority`   varchar(20) COLLATE utf8mb4_unicode_ci NULL,
            `Secret`     int NULL,
            `Article`    varchar(30) COLLATE utf8mb4_unicode_ci NULL
        ) ENGINE=InnoDB;
        INSERT INTO `tmpAsmItems` (`Seq`, `Title`, `Txt`, `Decides`, `TypeCode`, `Kind`, `Seats`, `Opts`, `Represents`)
            SELECT j.`iseq`, TRIM(j.`Title`), IFNULL(j.`Txt`, ''), IFNULL(j.`Decides`, 0), IFNULL(j.`TypeCode`, 'other'),
                   IFNULL(j.`Kind`, 'yes_no'), IFNULL(j.`Seats`, 1), j.`Opts`, IFNULL(j.`Represents`, 0)
            FROM JSON_TABLE(_Items, '$[*]' COLUMNS (
                `iseq` FOR ORDINALITY, `Title` VARCHAR(400) PATH '$.Title', `Txt` VARCHAR(16000) PATH '$.Text',
                `Decides` INT PATH '$.Decides', `TypeCode` VARCHAR(20) PATH '$.TypeCode', `Kind` VARCHAR(20) PATH '$.Kind',
                `Seats` INT PATH '$.Seats', `Opts` JSON PATH '$.Options', `Represents` INT PATH '$.Represents')) j;
        UPDATE `tmpAsmItems` t SET t.`NOpt` = IF(JSON_TYPE(t.`Opts`) = 'ARRAY', JSON_LENGTH(t.`Opts`), 0);
        UPDATE `tmpAsmItems` t SET t.`BadOpt` = (SELECT COUNT(*) FROM JSON_TABLE(IF(JSON_TYPE(t.`Opts`) = 'ARRAY', t.`Opts`, JSON_ARRAY()),
                                                  '$[*]' COLUMNS (`Label` VARCHAR(400) PATH '$')) o
                                                  WHERE CHAR_LENGTH(TRIM(IFNULL(o.`Label`, ''))) < 1 OR CHAR_LENGTH(o.`Label`) > 120);
        UPDATE `tmpAsmItems` t
            INNER JOIN `StatuteDecisionTypes` d ON d.`StatuteID` = mystat AND d.`TypeCode` = t.`TypeCode` COLLATE utf8mb4_unicode_ci AND d.`Body` = _Body
            SET t.`Majority` = d.`Majority`, t.`Secret` = d.`Secret`, t.`Article` = d.`Article`;
        SELECT COUNT(*) INTO mybad FROM `tmpAsmItems` t
            WHERE CHAR_LENGTH(IFNULL(t.`Title`, '')) < 3 OR CHAR_LENGTH(IFNULL(t.`Title`, '')) > 200 OR CHAR_LENGTH(IFNULL(t.`Txt`, '')) > 5000
               OR t.`Decides` NOT IN (0, 1) OR t.`Represents` NOT IN (0, 1)
               OR (t.`Opts` IS NOT NULL AND JSON_TYPE(t.`Opts`) <> 'ARRAY') OR t.`BadOpt` > 0
               OR (t.`Decides` = 0 AND (t.`NOpt` <> 0 OR t.`Represents` = 1))
               OR (t.`Decides` = 1 AND (t.`Majority` IS NULL
                   OR IFNULL(t.`Kind`, '') NOT IN ('yes_no', 'choice', 'election')
                   OR (t.`Kind` = 'yes_no' AND t.`NOpt` <> 0)
                   OR (t.`Kind` = 'choice' AND t.`NOpt` NOT BETWEEN 2 AND 30)
                   OR (t.`Kind` = 'election' AND (t.`NOpt` NOT BETWEEN 1 AND 30 OR t.`Seats` < 1 OR t.`Seats` > t.`NOpt`))
                   OR (t.`Represents` = 1 AND t.`Kind` <> 'election')));
        IF mybad > 0 THEN
            SELECT 118293 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `VoteRollFill`(_ClubID, mystat, _Body, mytoday);
    SELECT COUNT(*), IFNULL(SUM(r.`Eligible`), 0) INTO mysize, myeligible FROM `tmpVoteRoll` r;
    IF IFNULL(_Apply, 0) = 0 THEN
        SELECT 'preview' AS _set, mystat AS `StatuteID`, myversion AS `Version`, IFNULL(myref, '') AS `Reference`, _Body AS `Body`,
               myquorum AS `Quorum`, myqart AS `QuorumArticle`, IFNULL(mynotice, 0) AS `NoticeDays`, IFNULL(mynart, '') AS `NoticeArticle`,
               DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL IFNULL(mynotice, 0) DAY, '%Y-%m-%dT%H:%i:%sZ') AS `EarliestStart`,
               myremote AS `Remote`, myrart AS `RemoteArticle`, myproxies AS `ProxiesAllowed`, mylimit AS `ProxyLimit`, mypart AS `ProxiesArticle`,
               mytie AS `TieRule`, mytart AS `TieArticle`, mywaitmin AS `WaitMinutes`, mywaitq AS `WaitQuorum`, mywart AS `WaitArticle`,
               DATE_FORMAT(mytoday, '%Y-%m-%d') AS `RollDate`, mysize AS `RollSize`, myeligible AS `Eligible`, mysendcode AS `SendCode`;
        SELECT 'types' AS _set, d.`TypeCode`, d.`Majority`, d.`Secret`, d.`Article`
            FROM `StatuteDecisionTypes` d WHERE d.`StatuteID` = mystat AND d.`Body` = _Body ORDER BY d.`TypeCode`;
        SELECT 'reasons' AS _set, r.`Reason`, COUNT(*) AS `People` FROM `tmpVoteRoll` r WHERE r.`Eligible` = 0 GROUP BY r.`Reason`;
        SELECT 'roll' AS _set, r.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`
            FROM `tmpVoteRoll` r ORDER BY r.`Surname`, r.`Name`, r.`MemberNo`;
        SELECT 0 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myeligible = 0 THEN
        SELECT 118229 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteTell`;
    CREATE TEMPORARY TABLE `tmpVoteTell` (
        `UserID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `LangID` int(11) UNSIGNED NOT NULL DEFAULT 5,
        `Push`   tinyint(1) UNSIGNED NOT NULL DEFAULT 1
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
        SELECT p.`UserID` FROM `tmpVoteRoll` r INNER JOIN `Persons` p ON p.`PersonID` = r.`PersonID`
        WHERE p.`UserID` IS NOT NULL AND p.`UserID` <> _UserID;
    INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
        SELECT g.`AdultUserID` FROM `tmpVoteRoll` r
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = r.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        WHERE (r.`Age` IS NULL OR r.`Age` < 18) AND g.`AdultUserID` <> _UserID;
    DELETE t FROM `tmpVoteTell` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID` WHERE u.`DeletedAt` IS NOT NULL;
    UPDATE `tmpVoteTell` t
        INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = t.`UserID` AND p.`ClubID` = _ClubID
        SET t.`Push` = IFNULL(p.`PushOn`, 1), t.`LangID` = IFNULL(u.`LangID`, 5);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    SET myyear = YEAR(mytoday);
    SET mywhen = DATE_FORMAT(CONVERT_TZ(_StartsAt, 'UTC', 'Europe/Zagreb'), '%e.%c.%Y. %H:%i');
    START TRANSACTION;
    CALL `VoteNumberNext`(_ClubID, myyear, myno);
    INSERT INTO `Votes` (`ClubID`, `Year`, `No`, `Title`, `TypeCode`, `Body`, `StatuteID`, `Binding`, `EVoteArticle`, `Majority`, `Quorum`,
                         `QuorumArticle`, `Secret`, `TypeArticle`, `StartsAt`, `RollDate`, `RollSize`, `RollEligible`, `Status`,
                         `CalledByUserID`, `CalledByName`, `CalledByRole`, `CalledAt`, `EndsAt`, `NoticeDays`, `NoticeArticle`, `Mode`)
        VALUES (_ClubID, myyear, myno, LEFT(TRIM(_Title), 200), 'other', _Body, mystat, 1, '', 'present_half', myquorum, myqart, 0, '',
                _StartsAt, mytoday, mysize, myeligible, 'called', _UserID, IFNULL(myname, ''), myrole, UTC_TIMESTAMP(), NULL,
                IFNULL(mynotice, 0), IFNULL(mynart, ''), 'session');
    SET myid = LAST_INSERT_ID();
    INSERT INTO `VoteRoll` (`VoteID`, `MemberID`, `MemberNo`, `Name`, `Surname`, `Category`, `Age`, `Eligible`, `Reason`, `Casts`,
                            `FrozenEligible`, `FrozenReason`)
        SELECT myid, r.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`,
               r.`Eligible`, r.`Reason`
        FROM `tmpVoteRoll` r;
    INSERT INTO `Assemblies` (`VoteID`, `Regular`, `Place`, `Remote`, `RemoteArticle`, `OnlineUrl`, `ProxiesAllowed`, `ProxyLimit`,
                              `ProxiesArticle`, `TieRule`, `TieArticle`, `WaitMinutes`, `WaitQuorum`, `WaitArticle`, `RepeatOfVoteID`)
        VALUES (myid, IF(IFNULL(_Regular, 0) = 1 AND _Body = 'assembly', 1, 0), LEFT(TRIM(_Place), 200), IF(IFNULL(_Remote, 0) = 1, 1, 0),
                IF(IFNULL(_Remote, 0) = 1, myrart, ''), IF(IFNULL(_Remote, 0) = 1, LEFT(TRIM(_OnlineUrl), 300), ''),
                myproxies, IF(myproxies = 1, mylimit, 0), IF(myproxies = 1, mypart, ''), mytie, mytart, mywaitmin, mywaitq, mywart,
                NULLIF(IFNULL(_RepeatOf, 0), 0));
    INSERT INTO `AssemblyItems` (`VoteID`, `Seq`, `Title`, `Text`, `Decides`, `TypeCode`, `Majority`, `Secret`, `TypeArticle`, `Kind`,
                                 `Seats`, `Options`, `Represents`)
        SELECT myid, t.`Seq`, LEFT(t.`Title`, 200), LEFT(t.`Txt`, 5000), t.`Decides`, IF(t.`Decides` = 1, t.`TypeCode`, 'other'),
               IFNULL(t.`Majority`, 'present_half'), IF(t.`Decides` = 1, IFNULL(t.`Secret`, 0), 0), IF(t.`Decides` = 1, IFNULL(t.`Article`, ''), ''),
               IF(t.`Decides` = 1, t.`Kind`, 'yes_no'), IF(t.`Decides` = 1 AND t.`Kind` = 'election', t.`Seats`, 1),
               IF(t.`Decides` = 1 AND t.`Kind` <> 'yes_no', t.`Opts`, JSON_ARRAY()), IF(t.`Decides` = 1, t.`Represents`, 0)
        FROM `tmpAsmItems` t ORDER BY t.`Seq`;
    CALL `AssemblyContentBuild`(myid, mycontent);
    SET mypayload = CAST(JSON_OBJECT(
        'Rules', JSON_OBJECT('ClubID', _ClubID, 'Year', myyear, 'No', myno, 'Title', LEFT(TRIM(_Title), 200), 'Mode', 'session',
                             'Body', _Body, 'StatuteID', mystat, 'Binding', 1, 'Quorum', myquorum, 'RollDate', DATE_FORMAT(mytoday, '%Y-%m-%d'),
                             'StartsAt', DATE_FORMAT(_StartsAt, '%Y-%m-%d %H:%i:%s'), 'NoticeDays', IFNULL(mynotice, 0),
                             'Place', LEFT(TRIM(_Place), 200), 'Remote', IF(IFNULL(_Remote, 0) = 1, 1, 0),
                             'ProxiesAllowed', myproxies, 'ProxyLimit', IF(myproxies = 1, mylimit, 0), 'TieRule', mytie,
                             'WaitMinutes', mywaitmin, 'WaitQuorum', mywaitq),
        'Content', CAST(mycontent AS JSON)) AS CHAR CHARACTER SET utf8mb4);
    CALL `VoteChainAdd`(myid, 'called', mypayload, myseq, myhash);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'vote_called', myid,
               LEFT(CONCAT(IF(t.`LangID` = 1, 'Session', 'Sjednica'), ' ', myno, '/', myyear, ' · ', IFNULL(myclubname, ''), ': ',
                           TRIM(_Title), ' · ', mywhen), 255)
        FROM `tmpVoteTell` t;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmItems`;
    SELECT 'vote' AS _set, v.`VoteID`, v.`ClubID`, v.`Year`, v.`No`, v.`Title`, DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`,
           v.`RollSize`, v.`RollEligible`
        FROM `Votes` v WHERE v.`VoteID` = myid;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(t.`Push`, 0) AS `Push`
        FROM `Notifications` n
        LEFT JOIN `tmpVoteTell` t ON t.`UserID` = n.`UserID`
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'vote_called' AND n.`RefID` = myid;
    SELECT 'counts' AS _set, COUNT(*) AS `People`, CAST(IFNULL(SUM(t.`Push` = 1), 0) AS UNSIGNED) AS `Push` FROM `tmpVoteTell` t;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
