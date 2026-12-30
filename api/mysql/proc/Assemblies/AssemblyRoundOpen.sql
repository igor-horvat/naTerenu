USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyRoundOpen`;
DELIMITER $$
CREATE PROCEDURE `AssemblyRoundOpen`(
    IN _UserID  INT UNSIGNED,
    IN _VoteID  INT UNSIGNED,          -- the session
    IN _ItemID  INT UNSIGNED,          -- the agenda item voted on
    IN _Minutes TINYINT UNSIGNED,      -- how long the phones may vote: 1..30
    IN _Reason  VARCHAR(6),            -- first | tie (the statute's repeat after an equal vote) | again (no result: a choice, an election)
    IN _Options JSON,                  -- a repeat of a choice / an election: the candidates still in it (labels of the item's), else NULL
    IN _Seats   TINYINT UNSIGNED       -- a repeated election: the seats still to fill; else 0 (the item's)
)
MyProc:BEGIN
    -- THE CHAIR OPENS A ROUND OF VOTING ON ONE ITEM (task 82; PLAN §4.27 steps 2-5). The desk (AssemblyAccess _Desk: 118266),
    -- ClubWriteCheck, ClubSendCheck 'parents' (its alerts), the session opened (118268) and not ended (118270), NO OTHER ROUND OPEN (118273), an item of this session that is
    -- voted (118275; minutes 1..30). A first round once per item; a REPEAT (tie | again) only after the last round of the item was
    -- counted, at most 3 rounds, a tie only where the statute repeats it (TieRule repeat, or chair with a secret item), again only for a
    -- choice or an election, the candidates a subset of the item's (a choice 2+, an election 1+ for 1..that many seats): 118276. The API
    -- decides from the last round's result that it was a tie or had no result before it asks.
    -- THE QUORUM, NOW: everybody with the right who is in, and the members their present proxies represent (AssemblyLiveFill);
    -- the body's quorum, or the statute's lower one once its wait is over (Reduced); none = no round (118274).
    -- ONE TRANSACTION, the session's row locked: the round's Votes row (Mode round, the session's number, the item's rules, StartsAt
    -- now, EndsAt now + the minutes), its roll (the session's), its one proposal and candidates, its voters FROZEN
    -- (AssemblyRoundVoters), its chain (`called` as a vote's, then `opened`: VoteOpenApply), the session's `round_opened` event (who
    -- could vote, as numbers and the list), paper done at once when nobody votes on paper, and an alert `session_round` to whoever
    -- may give a ballot by phone (the member's own account or a full guardian, as the roll says; a proxy's holder).
    -- Sets: round { VoteID, ItemSeq, RoundNo, EndsAt, Present, Room, Online, Proxies, PaperVoters, Quorum, Reduced }, alerts.
    DECLARE myclub, mylock, myid, mylastnotif, myno, mystat INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myopened, myfinished, mywaited, mylastfin DATETIME DEFAULT NULL;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mybody VARCHAR(12) DEFAULT '';
    DECLARE myquorum, mywaitq, mytie VARCHAR(12) DEFAULT '';
    DECLARE myqart, mywart VARCHAR(30) DEFAULT '';
    DECLARE mywaitmin SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myeligible, mysize, mypresent, myroom, myonline, myproxies, mypapervoters, myrounds, mybad, mygood INT DEFAULT 0;
    DECLARE myreduced, mysecret, myitemseats, myseats, myseq8 TINYINT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE mytitle VARCHAR(200) DEFAULT '';
    DECLARE mytext TEXT DEFAULT NULL;
    DECLARE mytype VARCHAR(20) DEFAULT '';
    DECLARE mymajority VARCHAR(20) DEFAULT '';
    DECLARE mytypeart VARCHAR(30) DEFAULT '';
    DECLARE myitemopts JSON DEFAULT NULL;
    DECLARE myrolldate DATE DEFAULT NULL;
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE mycontent, mypayload, myvoters MEDIUMTEXT DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mystarts, myends DATETIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyRoundOpen: ', IFNULL(@myerr, '')), 100));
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
    -- the round's alert goes out in the club's name (a session is only called in an active club, which may have paused since)
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Minutes, 0) NOT BETWEEN 1 AND 30 OR IFNULL(_Reason, '') NOT IN ('first', 'tie', 'again') THEN
        SELECT 118275 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT i.`Seq`, i.`Title`, i.`Text`, i.`TypeCode`, i.`Majority`, i.`Secret`, i.`TypeArticle`, i.`Kind`, i.`Seats`, i.`Options`
        INTO myseq8, mytitle, mytext, mytype, mymajority, mysecret, mytypeart, mykind, myitemseats, myitemopts
        FROM `AssemblyItems` i WHERE i.`ItemID` = _ItemID AND i.`VoteID` = _VoteID AND i.`Decides` = 1 LIMIT 1;
    IF IFNULL(myseq8, 0) = 0 THEN
        SELECT 118275 AS exit_code; LEAVE MyProc;
    END IF;
    -- the candidates of this round: the item's, or (a repeat) the labels sent, each one of the item's, once
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmOpts`;
    CREATE TEMPORARY TABLE `tmpAsmOpts` (
        `Seq`   tinyint(3) UNSIGNED NOT NULL PRIMARY KEY,
        `Label` varchar(400) COLLATE utf8mb4_unicode_ci NULL,
        `Good`  int NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;
    IF mykind <> 'yes_no' THEN
        INSERT INTO `tmpAsmOpts` (`Seq`, `Label`)
            SELECT o.`oseq`, TRIM(o.`Label`)
            FROM JSON_TABLE(IF(_Reason <> 'first' AND _Options IS NOT NULL AND JSON_TYPE(_Options) = 'ARRAY', _Options, IFNULL(myitemopts, JSON_ARRAY())),
                            '$[*]' COLUMNS (`oseq` FOR ORDINALITY, `Label` VARCHAR(400) PATH '$')) o;
        UPDATE `tmpAsmOpts` t SET t.`Good` = 1
            WHERE JSON_CONTAINS(IFNULL(myitemopts, JSON_ARRAY()), JSON_QUOTE(t.`Label`));
        SELECT COUNT(*), COUNT(DISTINCT t.`Label`), IFNULL(SUM(t.`Good`), 0) INTO mybad, mygood, myrounds FROM `tmpAsmOpts` t;
        IF mybad <> mygood OR myrounds <> mybad THEN
            SELECT 118276 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SET myseats = IF(mykind = 'election', IF(_Reason <> 'first' AND IFNULL(_Seats, 0) > 0, _Seats, myitemseats), 1);
    IF (mykind = 'choice' AND mybad < 2) OR (mykind = 'election' AND (mybad < 1 OR myseats < 1 OR myseats > myitemseats OR myseats > mybad)) THEN
        SELECT 118276 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    SET SESSION group_concat_max_len = 16777216;
    START TRANSACTION;
    SELECT v.`Status`, v.`OpenedAt`, v.`FinishedAt`, v.`Year`, v.`No`, v.`Body`, v.`StatuteID`, v.`Quorum`, v.`QuorumArticle`, v.`RollEligible`,
           v.`RollSize`, v.`RollDate`
        INTO mystatus, myopened, myfinished, myyear, myno, mybody, mystat, myquorum, myqart, myeligible, mysize, myrolldate
        FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    SELECT a.`WaitStartedAt`, a.`WaitMinutes`, a.`WaitQuorum`, a.`WaitArticle`, a.`TieRule` INTO mywaited, mywaitmin, mywaitq, mywart, mytie
        FROM `Assemblies` a WHERE a.`VoteID` = _VoteID;
    IF mystatus <> 'called' OR myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF myopened IS NULL THEN
        ROLLBACK;
        SELECT 118268 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Votes` v WHERE v.`ParentVoteID` = _VoteID AND v.`Mode` = 'round' AND v.`FinishedAt` IS NULL) THEN
        ROLLBACK;
        SELECT 118273 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*), MAX(v.`FinishedAt`) INTO myrounds, mylastfin FROM `AssemblyRounds` r INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID`
        WHERE r.`ItemID` = _ItemID;
    IF (_Reason = 'first' AND myrounds > 0) OR (_Reason <> 'first' AND (myrounds NOT BETWEEN 1 AND 2))
       OR (_Reason = 'tie' AND NOT (mytie = 'repeat' OR (mytie = 'chair' AND mysecret = 1)))
       OR (_Reason = 'again' AND mykind = 'yes_no') THEN
        ROLLBACK;
        SELECT 118276 AS exit_code; LEAVE MyProc;
    END IF;
    -- the quorum now: the body's, or the statute's lower one once its wait is over
    IF mywaited IS NOT NULL AND mywaitmin > 0 AND mywaited + INTERVAL mywaitmin MINUTE <= UTC_TIMESTAMP() THEN
        SET myquorum = mywaitq; SET myqart = mywart; SET myreduced = 1;
    END IF;
    CALL `AssemblyLiveFill`(_VoteID);
    SELECT COUNT(*), IFNULL(SUM(t.`Via` = 'room'), 0), IFNULL(SUM(t.`Via` = 'online'), 0), IFNULL(SUM(t.`Via` = 'proxy'), 0), IFNULL(SUM(t.`Paper`), 0)
        INTO mypresent, myroom, myonline, myproxies, mypapervoters FROM `tmpAsmVoters` t;
    IF mypresent = 0 OR NOT ((myquorum = 'none') OR (myquorum = 'third' AND mypresent * 3 >= myeligible)
                             OR (myquorum = 'half' AND mypresent * 2 > myeligible) OR (myquorum = 'two_thirds' AND mypresent * 3 >= 2 * myeligible)) THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpAsmVoters`;
        SELECT 118274 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystarts = UTC_TIMESTAMP();
    SET myends = mystarts + INTERVAL _Minutes MINUTE;
    INSERT INTO `Votes` (`ClubID`, `Year`, `No`, `Title`, `TypeCode`, `Body`, `StatuteID`, `Binding`, `EVoteArticle`, `Majority`, `Quorum`,
                         `QuorumArticle`, `Secret`, `TypeArticle`, `StartsAt`, `RollDate`, `RollSize`, `RollEligible`, `Status`,
                         `CalledByUserID`, `CalledByName`, `CalledByRole`, `CalledAt`, `EndsAt`, `NoticeDays`, `NoticeArticle`,
                         `Mode`, `ParentVoteID`, `ItemSeq`, `RoundNo`)
        VALUES (myclub, myyear, myno, mytitle, mytype, mybody, mystat, 1, '', mymajority, myquorum, myqart, mysecret, mytypeart,
                mystarts, myrolldate, mysize, myeligible, 'called', _UserID, IFNULL(myname, ''), myrole, mystarts, myends, 0, '',
                'round', _VoteID, myseq8, myrounds + 1);
    SET myid = LAST_INSERT_ID();
    INSERT INTO `VoteRoll` (`VoteID`, `MemberID`, `MemberNo`, `Name`, `Surname`, `Category`, `Age`, `Eligible`, `Reason`, `Casts`,
                            `FrozenEligible`, `FrozenReason`, `AddedLater`)
        SELECT myid, r.`MemberID`, r.`MemberNo`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`, r.`Reason`, r.`Casts`,
               r.`FrozenEligible`, r.`FrozenReason`, r.`AddedLater`
        FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID;
    INSERT INTO `VoteProposals` (`VoteID`, `Seq`, `Kind`, `Title`, `Text`, `Seats`) VALUES (myid, 1, mykind, mytitle, LEFT(IFNULL(mytext, ''), 5000), myseats);
    INSERT INTO `VoteOptions` (`ProposalID`, `Seq`, `Label`)
        SELECT p.`ProposalID`, t.`Seq`, LEFT(t.`Label`, 120) FROM `tmpAsmOpts` t INNER JOIN `VoteProposals` p ON p.`VoteID` = myid AND p.`Seq` = 1
        ORDER BY t.`Seq`;
    INSERT INTO `AssemblyRounds` (`VoteID`, `SessionVoteID`, `ItemID`, `RoundNo`, `Reason`, `Minutes`, `Present`, `Room`, `Online`, `Proxies`,
                                  `PaperVoters`, `Quorum`, `Reduced`, `Seats`, `PaperDoneAt`, `PaperDoneByUserID`, `PaperDoneByName`,
                                  `OpenedByUserID`, `OpenedByName`)
        VALUES (myid, _VoteID, _ItemID, myrounds + 1, _Reason, _Minutes, mypresent, myroom, myonline, myproxies, mypapervoters, myquorum,
                myreduced, myseats, IF(mypapervoters = 0, mystarts, NULL), IF(mypapervoters = 0, _UserID, NULL),
                IF(mypapervoters = 0, IFNULL(myname, ''), ''), _UserID, IFNULL(myname, ''));
    INSERT INTO `AssemblyRoundVoters` (`VoteID`, `MemberID`, `Via`, `Paper`, `HolderMemberID`, `ProxyID`)
        SELECT myid, t.`MemberID`, t.`Via`, t.`Paper`, t.`HolderMemberID`, t.`ProxyID` FROM `tmpAsmVoters` t;
    -- the round's own chain: called (as a vote's), then opened
    CALL `VoteContentBuild`(myid, mycontent);
    SET mypayload = CAST(JSON_OBJECT(
        'Rules', JSON_OBJECT('ClubID', myclub, 'Year', myyear, 'No', myno, 'Title', mytitle, 'TypeCode', mytype, 'Body', mybody,
                             'StatuteID', mystat, 'Binding', 1, 'Majority', mymajority, 'Quorum', myquorum, 'Secret', mysecret,
                             'RollDate', DATE_FORMAT(myrolldate, '%Y-%m-%d'), 'StartsAt', DATE_FORMAT(mystarts, '%Y-%m-%d %H:%i:%s'),
                             'EndsAt', DATE_FORMAT(myends, '%Y-%m-%d %H:%i:%s'), 'NoticeDays', 0, 'Mode', 'round', 'Session', _VoteID,
                             'ItemSeq', myseq8, 'RoundNo', myrounds + 1, 'Present', mypresent, 'Reduced', myreduced),
        'Content', CAST(mycontent AS JSON)) AS CHAR CHARACTER SET utf8mb4);
    CALL `VoteChainAdd`(myid, 'called', mypayload, myseq, myhash);
    CALL `VoteOpenApply`(myid);
    -- the session's chain names the round and who could vote in it
    SELECT GROUP_CONCAT(CONCAT('[', t.`MemberID`, ',"', t.`Via`, '",', t.`Paper`, ',', IFNULL(t.`HolderMemberID`, 0), ']') ORDER BY t.`MemberID` SEPARATOR ',')
        INTO myvoters FROM `tmpAsmVoters` t;
    CALL `VoteChainAdd`(_VoteID, 'round_opened',
        CAST(JSON_OBJECT('RoundVoteID', myid, 'ItemID', _ItemID, 'ItemSeq', myseq8, 'RoundNo', myrounds + 1, 'Reason', _Reason,
                         'Minutes', _Minutes, 'Present', mypresent, 'Room', myroom, 'Online', myonline, 'Proxies', myproxies,
                         'PaperVoters', mypapervoters, 'Quorum', myquorum, 'Reduced', myreduced,
                         'Voters', CAST(CONCAT('[', IFNULL(myvoters, ''), ']') AS JSON)) AS CHAR CHARACTER SET utf8mb4),
        myseq, myhash);
    -- who is told on the phone: whoever may give a voter's ballot by phone
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteTell`;
    CREATE TEMPORARY TABLE `tmpVoteTell` (
        `UserID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `LangID` int(11) UNSIGNED NOT NULL DEFAULT 5,
        `Push`   tinyint(1) UNSIGNED NOT NULL DEFAULT 1
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
        SELECT p.`UserID` FROM `AssemblyRoundVoters` rv
        INNER JOIN `VoteRoll` r ON r.`VoteID` = rv.`VoteID` AND r.`MemberID` = rv.`MemberID` AND r.`Casts` = 'self'
        INNER JOIN `ClubMembers` m ON m.`MemberID` = rv.`MemberID` INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE rv.`VoteID` = myid AND rv.`Paper` = 0 AND rv.`Via` <> 'proxy' AND p.`UserID` IS NOT NULL;
    INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
        SELECT g.`AdultUserID` FROM `AssemblyRoundVoters` rv
        INNER JOIN `VoteRoll` r ON r.`VoteID` = rv.`VoteID` AND r.`MemberID` = rv.`MemberID` AND r.`Casts` = 'guardian'
        INNER JOIN `ClubMembers` m ON m.`MemberID` = rv.`MemberID`
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        WHERE rv.`VoteID` = myid AND rv.`Paper` = 0 AND rv.`Via` <> 'proxy';
    INSERT IGNORE INTO `tmpVoteTell` (`UserID`)
        SELECT p.`UserID` FROM `AssemblyRoundVoters` rv
        INNER JOIN `ClubMembers` m ON m.`MemberID` = rv.`HolderMemberID` INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE rv.`VoteID` = myid AND rv.`Paper` = 0 AND rv.`Via` = 'proxy' AND p.`UserID` IS NOT NULL;
    DELETE t FROM `tmpVoteTell` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID` WHERE u.`DeletedAt` IS NOT NULL;
    UPDATE `tmpVoteTell` t
        INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = t.`UserID` AND p.`ClubID` = myclub
        SET t.`Push` = IFNULL(p.`PushOn`, 1), t.`LangID` = IFNULL(u.`LangID`, 5);
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, _UserID, 'session_round', myid,
               LEFT(CONCAT(IF(t.`LangID` = 1, 'Voting open, item ', 'Glasanje otvoreno, točka '), myseq8, ' · ', IFNULL(myclubname, ''), ': ',
                           mytitle, ' · ', IF(t.`LangID` = 1, 'until ', 'do '), DATE_FORMAT(CONVERT_TZ(myends, 'UTC', 'Europe/Zagreb'), '%H:%i')), 255)
        FROM `tmpVoteTell` t;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmVoters`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmOpts`;
    SELECT 'round' AS _set, myid AS `VoteID`, _VoteID AS `SessionVoteID`, myseq8 AS `ItemSeq`, myrounds + 1 AS `RoundNo`,
           DATE_FORMAT(myends, '%Y-%m-%dT%H:%i:%sZ') AS `EndsAt`, mypresent AS `Present`, myroom AS `Room`, myonline AS `Online`,
           myproxies AS `Proxies`, mypapervoters AS `PaperVoters`, myquorum AS `Quorum`, myreduced AS `Reduced`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(t.`Push`, 0) AS `Push`
        FROM `Notifications` n LEFT JOIN `tmpVoteTell` t ON t.`UserID` = n.`UserID`
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'session_round' AND n.`RefID` = myid;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
