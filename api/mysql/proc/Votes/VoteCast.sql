USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteCast`;
DELIMITER $$
CREATE PROCEDURE `VoteCast`(
    IN _UserID   INT UNSIGNED,
    IN _VoteID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,       -- the member on the roll the vote is for (the caller, or the caller's child where a parent casts)
    IN _Choices  JSON                -- [{ ProposalID, Answer for | against | abstain | option, Picks [OptionID, ...] }]: EVERY proposal once
)
MyProc:BEGIN
    -- A BALLOT (task 81; PLAN §4.26 steps 2-3). The caller votes for a member on the vote's roll whom they act for (VoteMineFill:
    -- their own record, or a full guardian's child under 18), AS THE FROZEN ROLL SAYS (Casts self = the member's own account only,
    -- Casts guardian = a full guardian only: 118253, a 403); anybody else 118231. The member must have the right to vote (118252) and
    -- still be a member of the club (a member who left during the vote: 118255); ClubWriteCheck. THE BALLOT ANSWERS EVERY PROPOSAL
    -- ONCE (118254): a yes / no proposal for | against | abstain; a choice one option of its own or abstain; an election 1..Seats of
    -- its candidates (no repeats) or abstain. A vote of task 80 (no end, no proposals) takes no ballot (118263).
    -- ONE TRANSACTION WITH THE VOTE'S ROW LOCKED (so two taps, two phones or two parents wait for each other): the vote's clock first
    -- (VoteTickApply: opened at its start, counted at its end), then not open yet 118249, ended 118250 (UTC_TIMESTAMP(3) >= EndsAt:
    -- the last second counts, the next does not), cancelled 118265, ALREADY VOTED FOR THIS MEMBER 118251 (UK_VoteCasts_Member as well).
    -- Then: a random receipt, the chain's `cast` event, the member's VoteCasts row, and the choices --
    --   PUBLIC  VoteBallots by member and proposal; the `cast` event carries the choices too;
    --   SECRET  VoteSecretBallots: one row per proposal under a RANDOM key, with NO member, NO user, NO time and NO counter; the `cast`
    --           event carries the member and the receipt ONLY. Nothing of the choice is logged anywhere: this proc's error handler
    --           writes a number, never a message (a message could quote a value); nothing is audited.
    -- TASK 82, A ROUND OF A SESSION (Votes.Mode 'round'; AssemblyCastCheck): only a member present or represented at the round's
    -- opening (AssemblyRoundVoters: 118277); THE HOLDER OF THE MEMBER'S PROXY casts it (CastAs proxy); a member who votes on paper
    -- never by phone (118278) -- THE DESK types the paper (CastAs paper), TWICE BY TWO PEOPLE: the first entry waits
    -- (AssemblyPaperEntries pending; set paper), the same choices from another person make the ballot (118279 the same person,
    -- 118280 other choices), until the desk says the paper is done (118282; also after the round's minutes). A secret round's paper
    -- is its totals only (AssemblyPaperTotals: 118278 here). Still ONE BALLOT PER MEMBER (UK_VoteCasts_Member), whichever way it
    -- comes. The last ballot of a round may close it at once (VoteFinishApply: every phone voted and the paper done).
    -- A session itself takes no ballot (118263).
    -- Sets: cast { VoteID, MemberID, Receipt, CastAt, ChainSeq, ChainHash }; a first paper entry: paper { EntryID, State pending }.
    DECLARE myclub, myseq, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT NULL;
    DECLARE myeligible TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mycasts VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mysecret TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myends, myopened, myfinished DATETIME DEFAULT NULL;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE myprops, mygiven, mybad INT DEFAULT 0;
    DECLARE myreceipt CHAR(14) DEFAULT '';
    DECLARE myhex CHAR(12) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mychoices, mypayload MEDIUMTEXT DEFAULT NULL;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mynow DATETIME(3) DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mymode VARCHAR(10) DEFAULT 'vote';
    DECLARE mypending, mypendby INT UNSIGNED DEFAULT 0;
    DECLARE mypendkey MEDIUMTEXT DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        -- THE NUMBER ONLY: a MESSAGE_TEXT could quote a value of the ballot
        GET DIAGNOSTICS CONDITION 1 @myerrno = MYSQL_ERRNO;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('VoteCast: error ', IFNULL(@myerrno, 0)));
        SELECT 118221 AS exit_code;
    END;
    SELECT v.`ClubID`, v.`Secret`, v.`EndsAt`, v.`Mode` INTO myclub, mysecret, myends, mymode FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteMineFill`(_UserID, _VoteID);
    SELECT x.`Level` INTO mylevel FROM `tmpVoteMine` x WHERE x.`MemberID` = _MemberID LIMIT 1;
    IF mymode = 'session' THEN
        SELECT 118263 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymode = 'round' THEN
        CALL `AssemblyCastCheck`(_UserID, _VoteID, _MemberID, mylevel, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF mylevel IS NULL OR NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = myclub AND c.`Status` IN ('active', 'paused')) THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT r.`Eligible`, r.`Casts` INTO myeligible, mycasts FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _MemberID LIMIT 1;
    IF mylevel IN ('proxy', 'paper') THEN
        SET mycasts = mylevel;
    END IF;
    IF (mycasts = 'self' AND mylevel <> 'own') OR (mycasts = 'guardian' AND mylevel <> 'full') THEN
        SELECT 118253 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myends IS NULL OR NOT EXISTS (SELECT 1 FROM `VoteProposals` p WHERE p.`VoteID` = _VoteID) THEN
        SELECT 118263 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(myeligible, 0) = 0 THEN
        SELECT 118252 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`LeftDate` INTO myleft FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF myleft IS NOT NULL AND myleft <= mytoday THEN
        SELECT 118255 AS exit_code; LEAVE MyProc;
    END IF;
    -- the ballot: every proposal of the vote once, each answer of its kind
    IF _Choices IS NULL OR JSON_TYPE(_Choices) <> 'ARRAY' THEN
        SELECT 118254 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteChoice`;
    CREATE TEMPORARY TABLE `tmpVoteChoice` (
        `Idx`        int NOT NULL PRIMARY KEY,
        `ProposalID` int(11) UNSIGNED NULL,
        `Answer`     varchar(10) COLLATE utf8mb4_unicode_ci NULL,
        `Picks`      json NULL,
        `NPicks`     int NOT NULL DEFAULT 0,
        `Good`       int NOT NULL DEFAULT 0,
        `Kind`       varchar(10) COLLATE utf8mb4_unicode_ci NULL,
        `Seats`      int NOT NULL DEFAULT 0,
        `Sorted`     varchar(400) COLLATE utf8mb4_unicode_ci NULL
    ) ENGINE=InnoDB;
    INSERT INTO `tmpVoteChoice` (`Idx`, `ProposalID`, `Answer`, `Picks`)
        SELECT j.`idx`, j.`ProposalID`, j.`Answer`, j.`Picks`
        FROM JSON_TABLE(_Choices, '$[*]' COLUMNS (`idx` FOR ORDINALITY, `ProposalID` INT UNSIGNED PATH '$.ProposalID',
                                                 `Answer` VARCHAR(10) PATH '$.Answer', `Picks` JSON PATH '$.Picks')) j;
    UPDATE `tmpVoteChoice` t INNER JOIN `VoteProposals` p ON p.`ProposalID` = t.`ProposalID` AND p.`VoteID` = _VoteID
        SET t.`Kind` = p.`Kind`, t.`Seats` = p.`Seats`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVotePick`;
    CREATE TEMPORARY TABLE `tmpVotePick` (
        `Idx`      int NOT NULL,
        `OptionID` int(11) UNSIGNED NULL,
        `Good`     int NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;
    INSERT INTO `tmpVotePick` (`Idx`, `OptionID`)
        SELECT t.`Idx`, k.`OptionID` FROM `tmpVoteChoice` t,
            JSON_TABLE(IF(JSON_TYPE(t.`Picks`) = 'ARRAY', t.`Picks`, JSON_ARRAY()), '$[*]' COLUMNS (`OptionID` INT UNSIGNED PATH '$')) k;
    UPDATE `tmpVotePick` k INNER JOIN `tmpVoteChoice` t ON t.`Idx` = k.`Idx`
        INNER JOIN `VoteOptions` o ON o.`OptionID` = k.`OptionID` AND o.`ProposalID` = t.`ProposalID`
        SET k.`Good` = 1;
    -- one temporary table once per statement (MySQL cannot open it twice in one)
    UPDATE `tmpVoteChoice` t SET t.`NPicks` = (SELECT COUNT(*) FROM `tmpVotePick` k WHERE k.`Idx` = t.`Idx`);
    UPDATE `tmpVoteChoice` t SET t.`Good` = (SELECT COUNT(DISTINCT k.`OptionID`) FROM `tmpVotePick` k WHERE k.`Idx` = t.`Idx` AND k.`Good` = 1);
    UPDATE `tmpVoteChoice` t
        SET t.`Sorted` = (SELECT GROUP_CONCAT(DISTINCT k.`OptionID` ORDER BY k.`OptionID` SEPARATOR ',') FROM `tmpVotePick` k WHERE k.`Idx` = t.`Idx`);
    SELECT COUNT(*) INTO myprops FROM `VoteProposals` p WHERE p.`VoteID` = _VoteID;
    SELECT COUNT(*), COUNT(DISTINCT t.`ProposalID`) INTO mygiven, mybad FROM `tmpVoteChoice` t WHERE t.`Kind` IS NOT NULL;
    IF mygiven <> myprops OR mybad <> myprops OR (SELECT COUNT(*) FROM `tmpVoteChoice`) <> myprops THEN
        SELECT 118254 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mybad FROM `tmpVoteChoice` t
        WHERE NOT (
            (t.`Kind` = 'yes_no' AND t.`Answer` IN ('for', 'against', 'abstain') AND t.`NPicks` = 0)
            OR (t.`Kind` IN ('choice', 'election') AND t.`Answer` = 'abstain' AND t.`NPicks` = 0)
            OR (t.`Kind` = 'choice' AND t.`Answer` = 'option' AND t.`NPicks` = 1 AND t.`Good` = 1)
            OR (t.`Kind` = 'election' AND t.`Answer` = 'option' AND t.`NPicks` BETWEEN 1 AND t.`Seats` AND t.`Good` = t.`NPicks`));
    IF mybad > 0 THEN
        SELECT 118254 AS exit_code; LEAVE MyProc;
    END IF;
    SET SESSION group_concat_max_len = 16777216;
    SELECT GROUP_CONCAT(CAST(JSON_OBJECT('ProposalID', t.`ProposalID`, 'Answer', t.`Answer`,
                                         'Picks', IF(t.`Answer` = 'option', CAST(CONCAT('[', t.`Sorted`, ']') AS JSON), NULL)) AS CHAR CHARACTER SET utf8mb4)
                        ORDER BY t.`ProposalID` SEPARATOR ',')
        INTO mychoices FROM `tmpVoteChoice` t;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`VoteID` INTO mylock FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    CALL `VoteTickApply`(_VoteID);
    SET mynow = UTC_TIMESTAMP(3);
    SELECT v.`Status`, v.`OpenedAt`, v.`FinishedAt`, v.`EndsAt` INTO mystatus, myopened, myfinished, myends
        FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    IF mystatus = 'cancelled' THEN
        ROLLBACK;
        SELECT 118265 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycasts = 'paper' AND myfinished IS NULL THEN
        -- a paper ballot is typed after the round's minutes too, until the desk says the paper is done
        IF EXISTS (SELECT 1 FROM `AssemblyRounds` r WHERE r.`VoteID` = _VoteID AND r.`PaperDoneAt` IS NOT NULL) THEN
            ROLLBACK;
            SELECT 118282 AS exit_code; LEAVE MyProc;
        END IF;
        SET myends = GREATEST(myends, mynow + INTERVAL 1 SECOND);
    END IF;
    IF myfinished IS NOT NULL OR mynow >= myends THEN
        COMMIT;
        SELECT 118250 AS exit_code; LEAVE MyProc;
    END IF;
    IF myopened IS NULL THEN
        ROLLBACK;
        SELECT 118249 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `VoteCasts` k WHERE k.`VoteID` = _VoteID AND k.`MemberID` = _MemberID) THEN
        ROLLBACK;
        SELECT 118251 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycasts = 'paper' THEN
        SELECT e.`EntryID`, IFNULL(e.`EnteredByUserID`, 0), e.`ChoicesKey` INTO mypending, mypendby, mypendkey
            FROM `AssemblyPaperEntries` e
            WHERE e.`VoteID` = _VoteID AND e.`Kind` = 'ballot' AND e.`MemberID` = _MemberID AND e.`Status` = 'pending' LIMIT 1 FOR UPDATE;
        IF mypending = 0 THEN
            INSERT INTO `AssemblyPaperEntries` (`VoteID`, `Kind`, `MemberID`, `ChoicesKey`, `Status`, `EnteredByUserID`, `EnteredByName`, `EnteredAt`)
                VALUES (_VoteID, 'ballot', _MemberID, mychoices, 'pending', _UserID, IFNULL(myname, ''), UTC_TIMESTAMP());
            SET mypending = LAST_INSERT_ID();
            COMMIT;
            DROP TEMPORARY TABLE IF EXISTS `tmpVoteChoice`;
            DROP TEMPORARY TABLE IF EXISTS `tmpVotePick`;
            SELECT 'paper' AS _set, mypending AS `EntryID`, _MemberID AS `MemberID`, 'pending' AS `State`;
            SELECT 0 AS exit_code; LEAVE MyProc;
        END IF;
        IF mypendby = _UserID THEN
            ROLLBACK;
            SELECT 118279 AS exit_code; LEAVE MyProc;
        END IF;
        IF mypendkey <> mychoices THEN
            ROLLBACK;
            SELECT 118280 AS exit_code; LEAVE MyProc;
        END IF;
        UPDATE `AssemblyPaperEntries` e SET e.`Status` = 'confirmed', e.`ConfirmedByUserID` = _UserID, e.`ConfirmedByName` = IFNULL(myname, ''),
                                          e.`ConfirmedAt` = UTC_TIMESTAMP()
            WHERE e.`EntryID` = mypending;
    END IF;
    SET myhex = UPPER(HEX(RANDOM_BYTES(6)));
    SET myreceipt = CONCAT(SUBSTRING(myhex, 1, 4), '-', SUBSTRING(myhex, 5, 4), '-', SUBSTRING(myhex, 9, 4));
    IF mysecret = 1 THEN
        SET mypayload = CAST(JSON_OBJECT('MemberID', _MemberID, 'Receipt', myreceipt, 'CastAs', mycasts) AS CHAR CHARACTER SET utf8mb4);
    ELSE
        SET mypayload = CAST(JSON_OBJECT('MemberID', _MemberID, 'Receipt', myreceipt, 'CastAs', mycasts,
                                         'Choices', CAST(CONCAT('[', mychoices, ']') AS JSON)) AS CHAR CHARACTER SET utf8mb4);
    END IF;
    CALL `VoteChainAdd`(_VoteID, 'cast', mypayload, myseq, myhash);
    INSERT INTO `VoteCasts` (`VoteID`, `MemberID`, `CastAs`, `CastByUserID`, `CastByName`, `CastAt`, `Receipt`, `ChainSeq`)
        VALUES (_VoteID, _MemberID, mycasts, _UserID, IFNULL(myname, ''), mynow, myreceipt, myseq);
    IF mysecret = 1 THEN
        INSERT INTO `VoteSecretBallots` (`BallotKey`, `VoteID`, `ProposalID`, `Answer`, `Picks`)
            SELECT LOWER(HEX(RANDOM_BYTES(16))), _VoteID, t.`ProposalID`, t.`Answer`,
                   IF(t.`Answer` = 'option', CAST(CONCAT('[', t.`Sorted`, ']') AS JSON), NULL)
            FROM `tmpVoteChoice` t;
    ELSE
        INSERT INTO `VoteBallots` (`VoteID`, `MemberID`, `ProposalID`, `Answer`, `Picks`)
            SELECT _VoteID, _MemberID, t.`ProposalID`, t.`Answer`,
                   IF(t.`Answer` = 'option', CAST(CONCAT('[', t.`Sorted`, ']') AS JSON), NULL)
            FROM `tmpVoteChoice` t;
    END IF;
    IF mymode = 'round' THEN
        -- the last ballot of a round may end it: every phone voted and the paper done
        CALL `VoteFinishApply`(_VoteID);
    END IF;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteChoice`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVotePick`;
    SELECT 'cast' AS _set, _VoteID AS `VoteID`, _MemberID AS `MemberID`, myreceipt AS `Receipt`,
           DATE_FORMAT(mynow, '%Y-%m-%dT%H:%i:%sZ') AS `CastAt`, myseq AS `ChainSeq`, myhash AS `ChainHash`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
