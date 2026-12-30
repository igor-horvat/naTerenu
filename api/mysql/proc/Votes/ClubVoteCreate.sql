USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVoteCreate`;
DELIMITER $$
CREATE PROCEDURE `ClubVoteCreate`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _Title    VARCHAR(200),      -- what it is about (3..200 characters, one line; the API checked it: 42257)
    IN _TypeCode VARCHAR(20),       -- annual_report | financial_report | election | statute_change | fee | other
    IN _StartsAt DATETIME,          -- when the vote opens (UTC): after now, at most 180 days ahead; objections until then
    IN _EndsAt   DATETIME,          -- task 81: when it closes (UTC): more than an hour after the start, at most 30 days after it
    IN _Proposals JSON,             -- task 81: [{ Title, Text, Kind yes_no | choice | election, Seats, Options: ["...", ...] }], 1..10
    IN _Apply    TINYINT UNSIGNED   -- 0 = THE PREVIEW (the rules, the roll and its counts; writes nothing), 1 = CALL THE VOTE
)
MyProc:BEGIN
    -- CALL A VOTE AND FREEZE ITS VOTER ROLL (task 80; PLAN §4.25 steps 2-5). The president or the secretary (VoteBoardAccess, then
    -- 118226). THE CLUB'S CONFIRMED STATUTE VERSION decides everything (none = 118227): the kind's body, majority, secrecy and article
    -- (StatuteDecisionTypes), the body's quorum and WHETHER THE STATUTE LETS THAT BODY VOTE ELECTRONICALLY (StatuteBodies.EVote) --
    -- WITHOUT IT THE VOTE IS ONLY A CONSULTATION (Binding 0): the alert, every screen and paper say so first and never call it a
    -- decision. The kind's body missing from the statute = 118228.
    --   _Apply 0: 'preview' { StatuteID, Version, Reference, TypeCode, Body, Binding, EVoteArticle, Majority, Quorum, QuorumArticle,
    --             Secret, TypeArticle, RollDate, RollSize, Eligible, SendCode }, 'reasons' [{ Reason, People }], 'roll' (VoteRollFill's
    --             rows: MemberID, MemberNo, Name, Surname, Category, Age, Eligible, Reason, Casts) -- nothing is written.
    --   _Apply 1: ClubWriteCheck and ClubSendCheck 'parents' (nothing in setup: 117009), the start (118230), at least one member with
    --             the right to vote (118229); ONE TRANSACTION: the number of the year (VoteNumberNext: no gaps), the vote with the rules
    --             COPIED from the version, THE ROLL FROZEN (VoteRoll: every row with its reason, FrozenEligible / FrozenReason), an alert
    --             `vote_called` per account in its language -- the member's own account and, for a member under 18 (or with no date of
    --             birth), every full guardian; never the caller. A later payment, a new member, a birthday or a consent changes nothing.
    -- TASK 81 (binding votes, PLAN §4.26 step 1): THE PROPOSALS are written in the same transaction (VoteProposals, VoteOptions: never
    -- edited -- a mistake is cancelled and called again), the end (118247), THE NOTICE PERIOD FROM THE STATUTE (the body's
    -- NoticeDays: the start at least that many days after the call, 118246; copied onto the vote with its article), the proposals'
    -- shape (118248: 1..10; a title of 3..200 and a text of at most 5000 characters; yes_no no options, a choice 2..30, an election
    -- 1..30 candidates and 1..that many seats; an option 1..120 characters), and the chain's first event `called` (the frozen rules,
    -- the proposals and the roll: VoteChainAdd). The preview also says the notice period, the earliest start and SmallGroup (a secret
    -- vote with fewer than 5 people with the right to vote: secrecy cannot be promised).
    -- Sets: vote { VoteID, ClubID, Year, No, Title, Binding, StartsAt, EndsAt, RollSize, RollEligible }, alerts [{ NotificationID,
    --       UserID, Type, RefID, Message, Push }], counts { People, Push }.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystat, myid, mylastnotif, myno INT UNSIGNED DEFAULT 0;
    DECLARE myversion SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myref VARCHAR(120) DEFAULT '';
    DECLARE mybody, mymajority VARCHAR(20) DEFAULT '';
    DECLARE myquorum VARCHAR(12) DEFAULT '';
    DECLARE mysecret, myevote TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytypeart, myqart, myeart VARCHAR(30) DEFAULT '';
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE mysize, myeligible INT DEFAULT 0;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mynotice TINYINT UNSIGNED DEFAULT 0;
    DECLARE mynart VARCHAR(30) DEFAULT '';
    DECLARE mybad INT DEFAULT 0;
    DECLARE mycontent, mypayload MEDIUMTEXT DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVoteCreate: ', IFNULL(@myerr, '')), 100));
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
    SELECT IFNULL(MAX(s.`StatuteID`), 0) INTO mystat FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID AND s.`Status` = 'confirmed';
    IF mystat = 0 THEN
        SELECT 118227 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT s.`Version`, s.`Reference` INTO myversion, myref FROM `ClubStatutes` s WHERE s.`StatuteID` = mystat;
    SELECT t.`Body`, t.`Majority`, t.`Secret`, t.`Article` INTO mybody, mymajority, mysecret, mytypeart
        FROM `StatuteDecisionTypes` t WHERE t.`StatuteID` = mystat AND t.`TypeCode` = _TypeCode LIMIT 1;
    IF IFNULL(mybody, '') = '' THEN
        SELECT 118228 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT b.`Quorum`, b.`QuorumArticle`, b.`EVote`, b.`EVoteArticle`, b.`NoticeDays`, b.`NoticeArticle`
        INTO myquorum, myqart, myevote, myeart, mynotice, mynart
        FROM `StatuteBodies` b WHERE b.`StatuteID` = mystat AND b.`Body` = mybody LIMIT 1;
    IF IFNULL(myquorum, '') = '' THEN
        SELECT 118228 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 1 THEN
        IF CHAR_LENGTH(TRIM(IFNULL(_Title, ''))) < 3 THEN
            SELECT 118221 AS exit_code; LEAVE MyProc;
        END IF;
        IF _StartsAt IS NULL OR _StartsAt <= UTC_TIMESTAMP() OR _StartsAt > UTC_TIMESTAMP() + INTERVAL 180 DAY THEN
            SELECT 118230 AS exit_code; LEAVE MyProc;
        END IF;
        IF _StartsAt < UTC_TIMESTAMP() + INTERVAL IFNULL(mynotice, 0) DAY THEN
            SELECT 118246 AS exit_code; LEAVE MyProc;
        END IF;
        IF _EndsAt IS NULL OR _EndsAt < _StartsAt + INTERVAL 1 HOUR OR _EndsAt > _StartsAt + INTERVAL 30 DAY THEN
            SELECT 118247 AS exit_code; LEAVE MyProc;
        END IF;
        -- the proposals, checked before anything is written
        IF _Proposals IS NULL OR JSON_TYPE(_Proposals) <> 'ARRAY' OR JSON_LENGTH(_Proposals) < 1 OR JSON_LENGTH(_Proposals) > 10 THEN
            SELECT 118248 AS exit_code; LEAVE MyProc;
        END IF;
        DROP TEMPORARY TABLE IF EXISTS `tmpVoteProps`;
        CREATE TEMPORARY TABLE `tmpVoteProps` (
            `Seq`   tinyint(3) UNSIGNED NOT NULL PRIMARY KEY,
            `Title` varchar(400) COLLATE utf8mb4_unicode_ci NULL,
            `Txt`   mediumtext COLLATE utf8mb4_unicode_ci NULL,
            `Kind`  varchar(20) COLLATE utf8mb4_unicode_ci NULL,
            `Seats` int NULL,
            `Opts`  json NULL,
            `NOpt`  int NOT NULL DEFAULT 0
        ) ENGINE=InnoDB;
        INSERT INTO `tmpVoteProps` (`Seq`, `Title`, `Txt`, `Kind`, `Seats`, `Opts`)
            SELECT j.`pseq`, TRIM(j.`Title`), IFNULL(j.`Txt`, ''), j.`Kind`, j.`Seats`, j.`Opts`
            FROM JSON_TABLE(_Proposals, '$[*]' COLUMNS (
                `pseq` FOR ORDINALITY, `Title` VARCHAR(400) PATH '$.Title', `Txt` VARCHAR(16000) PATH '$.Text',
                `Kind` VARCHAR(20) PATH '$.Kind', `Seats` INT PATH '$.Seats', `Opts` JSON PATH '$.Options')) j;
        DROP TEMPORARY TABLE IF EXISTS `tmpVoteOpts`;
        CREATE TEMPORARY TABLE `tmpVoteOpts` (
            `PSeq`  tinyint(3) UNSIGNED NOT NULL,
            `OSeq`  tinyint(3) UNSIGNED NOT NULL,
            `Label` varchar(400) COLLATE utf8mb4_unicode_ci NULL,
            PRIMARY KEY (`PSeq`, `OSeq`)
        ) ENGINE=InnoDB;
        INSERT INTO `tmpVoteOpts` (`PSeq`, `OSeq`, `Label`)
            SELECT t.`Seq`, o.`oseq`, TRIM(o.`Label`)
            FROM `tmpVoteProps` t, JSON_TABLE(IF(JSON_TYPE(t.`Opts`) = 'ARRAY', t.`Opts`, JSON_ARRAY()), '$[*]' COLUMNS (
                `oseq` FOR ORDINALITY, `Label` VARCHAR(400) PATH '$')) o;
        UPDATE `tmpVoteProps` t SET t.`NOpt` = (SELECT COUNT(*) FROM `tmpVoteOpts` o WHERE o.`PSeq` = t.`Seq`);
        SELECT COUNT(*) INTO mybad FROM `tmpVoteProps` t
            WHERE CHAR_LENGTH(IFNULL(t.`Title`, '')) < 3 OR CHAR_LENGTH(IFNULL(t.`Title`, '')) > 200 OR CHAR_LENGTH(IFNULL(t.`Txt`, '')) > 5000
               OR IFNULL(t.`Kind`, '') NOT IN ('yes_no', 'choice', 'election')
               OR (t.`Opts` IS NOT NULL AND JSON_TYPE(t.`Opts`) <> 'ARRAY')
               OR (t.`Kind` = 'yes_no' AND t.`NOpt` <> 0)
               OR (t.`Kind` = 'choice' AND t.`NOpt` NOT BETWEEN 2 AND 30)
               OR (t.`Kind` = 'election' AND t.`NOpt` NOT BETWEEN 1 AND 30)
               OR (t.`Kind` = 'election' AND (IFNULL(t.`Seats`, 0) < 1 OR t.`Seats` > t.`NOpt`));
        IF mybad = 0 THEN
            SELECT COUNT(*) INTO mybad FROM `tmpVoteOpts` o WHERE CHAR_LENGTH(IFNULL(o.`Label`, '')) < 1 OR CHAR_LENGTH(o.`Label`) > 120;
        END IF;
        IF mybad > 0 THEN
            SELECT 118248 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `VoteRollFill`(_ClubID, mystat, mybody, mytoday);
    SELECT COUNT(*), IFNULL(SUM(r.`Eligible`), 0) INTO mysize, myeligible FROM `tmpVoteRoll` r;
    IF IFNULL(_Apply, 0) = 0 THEN
        SELECT 'preview' AS _set, mystat AS `StatuteID`, myversion AS `Version`, IFNULL(myref, '') AS `Reference`, _TypeCode AS `TypeCode`,
               mybody AS `Body`, IF(myevote = 1, 1, 0) AS `Binding`, IF(myevote = 1, myeart, '') AS `EVoteArticle`, mymajority AS `Majority`,
               myquorum AS `Quorum`, myqart AS `QuorumArticle`, mysecret AS `Secret`, mytypeart AS `TypeArticle`,
               DATE_FORMAT(mytoday, '%Y-%m-%d') AS `RollDate`, mysize AS `RollSize`, myeligible AS `Eligible`, mysendcode AS `SendCode`,
               IFNULL(mynotice, 0) AS `NoticeDays`, IFNULL(mynart, '') AS `NoticeArticle`,
               DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL IFNULL(mynotice, 0) DAY, '%Y-%m-%dT%H:%i:%sZ') AS `EarliestStart`,
               IF(mysecret = 1 AND myeligible < 5, 1, 0) AS `SmallGroup`;
        SELECT 'reasons' AS _set, r.`Reason`, COUNT(*) AS `People` FROM `tmpVoteRoll` r WHERE r.`Eligible` = 0 GROUP BY r.`Reason`;
        SELECT 'roll' AS _set, r.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`
            FROM `tmpVoteRoll` r ORDER BY r.`Surname`, r.`Name`, r.`MemberNo`;
        SELECT 0 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myeligible = 0 THEN
        SELECT 118229 AS exit_code; LEAVE MyProc;
    END IF;
    -- who is told: the roll's own accounts, and the full guardians of a member under 18 (or with no date of birth); never the caller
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
    START TRANSACTION;
    CALL `VoteNumberNext`(_ClubID, myyear, myno);
    INSERT INTO `Votes` (`ClubID`, `Year`, `No`, `Title`, `TypeCode`, `Body`, `StatuteID`, `Binding`, `EVoteArticle`, `Majority`, `Quorum`,
                         `QuorumArticle`, `Secret`, `TypeArticle`, `StartsAt`, `RollDate`, `RollSize`, `RollEligible`, `Status`,
                         `CalledByUserID`, `CalledByName`, `CalledByRole`, `CalledAt`, `EndsAt`, `NoticeDays`, `NoticeArticle`)
        VALUES (_ClubID, myyear, myno, LEFT(TRIM(_Title), 200), _TypeCode, mybody, mystat, IF(myevote = 1, 1, 0), IF(myevote = 1, myeart, ''),
                mymajority, myquorum, myqart, mysecret, mytypeart, _StartsAt, mytoday, mysize, myeligible, 'called',
                _UserID, IFNULL(myname, ''), myrole, UTC_TIMESTAMP(), _EndsAt, IFNULL(mynotice, 0), IFNULL(mynart, ''));
    SET myid = LAST_INSERT_ID();
    INSERT INTO `VoteRoll` (`VoteID`, `MemberID`, `MemberNo`, `Name`, `Surname`, `Category`, `Age`, `Eligible`, `Reason`, `Casts`,
                            `FrozenEligible`, `FrozenReason`)
        SELECT myid, r.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`,
               r.`Eligible`, r.`Reason`
        FROM `tmpVoteRoll` r;
    INSERT INTO `VoteProposals` (`VoteID`, `Seq`, `Kind`, `Title`, `Text`, `Seats`)
        SELECT myid, t.`Seq`, t.`Kind`, LEFT(t.`Title`, 200), LEFT(t.`Txt`, 5000), IF(t.`Kind` = 'election', t.`Seats`, 1)
        FROM `tmpVoteProps` t ORDER BY t.`Seq`;
    INSERT INTO `VoteOptions` (`ProposalID`, `Seq`, `Label`)
        SELECT p.`ProposalID`, o.`OSeq`, LEFT(o.`Label`, 120)
        FROM `tmpVoteOpts` o INNER JOIN `VoteProposals` p ON p.`VoteID` = myid AND p.`Seq` = o.`PSeq`
        ORDER BY o.`PSeq`, o.`OSeq`;
    CALL `VoteContentBuild`(myid, mycontent);
    SET mypayload = CAST(JSON_OBJECT(
        'Rules', JSON_OBJECT('ClubID', _ClubID, 'Year', myyear, 'No', myno, 'Title', LEFT(TRIM(_Title), 200), 'TypeCode', _TypeCode,
                             'Body', mybody, 'StatuteID', mystat, 'Binding', IF(myevote = 1, 1, 0), 'Majority', mymajority, 'Quorum', myquorum,
                             'Secret', mysecret, 'RollDate', DATE_FORMAT(mytoday, '%Y-%m-%d'),
                             'StartsAt', DATE_FORMAT(_StartsAt, '%Y-%m-%d %H:%i:%s'), 'EndsAt', DATE_FORMAT(_EndsAt, '%Y-%m-%d %H:%i:%s'),
                             'NoticeDays', IFNULL(mynotice, 0)),
        'Content', CAST(mycontent AS JSON)) AS CHAR CHARACTER SET utf8mb4);
    CALL `VoteChainAdd`(myid, 'called', mypayload, myseq, myhash);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'vote_called', myid,
               LEFT(CONCAT(IF(myevote = 1, IF(t.`LangID` = 1, 'Vote', 'Glasanje'),
                              IF(t.`LangID` = 1, 'Consultation, not a decision of the club', 'Savjetovanje, nije odluka kluba')),
                           ' ', myno, '/', myyear, ' · ', IFNULL(myclubname, ''), ': ', TRIM(_Title)), 255)
        FROM `tmpVoteTell` t;
    COMMIT;
    SELECT 'vote' AS _set, v.`VoteID`, v.`ClubID`, v.`Year`, v.`No`, v.`Title`, v.`Binding`, DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`,
           DATE_FORMAT(v.`EndsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EndsAt`, v.`RollSize`, v.`RollEligible`
        FROM `Votes` v WHERE v.`VoteID` = myid;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(t.`Push`, 0) AS `Push`
        FROM `Notifications` n
        LEFT JOIN `tmpVoteTell` t ON t.`UserID` = n.`UserID`
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'vote_called' AND n.`RefID` = myid;
    SELECT 'counts' AS _set, COUNT(*) AS `People`, CAST(IFNULL(SUM(t.`Push` = 1), 0) AS UNSIGNED) AS `Push` FROM `tmpVoteTell` t;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
