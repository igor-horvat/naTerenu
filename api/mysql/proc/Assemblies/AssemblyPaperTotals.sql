USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyPaperTotals`;
DELIMITER $$
CREATE PROCEDURE `AssemblyPaperTotals`(
    IN _UserID  INT UNSIGNED,
    IN _VoteID  INT UNSIGNED,           -- a SECRET round
    IN _Counts  JSON,                   -- [[ProposalID, "Answer", OptionID, Votes], ...] as VoteCountFill counts (the API builds it)
    IN _Ballots SMALLINT UNSIGNED,      -- paper ballots in the box
    IN _Invalid SMALLINT UNSIGNED       -- of them not valid
)
MyProc:BEGIN
    -- A SECRET ROUND'S PAPER: ONLY THE TOTALS, TYPED TWICE (task 82; PLAN §4.27 step 2). Nobody's paper ballot is entered one by one
    -- (that would tie a member to a choice): the desk counts the box and types the totals; A SECOND PERSON OF THE DESK types them
    -- again, and only the same totals confirm them (118279 the same person, 118280 different: the first entry stays until it is
    -- withdrawn). The desk (AssemblyRoundDesk), a secret round (118278) not counted (118270), its paper not done (118282), no
    -- confirmed totals yet (118282), and the totals adding up (118281): the ballots at most the paper voters, the invalid at most the
    -- ballots, the valid ones = for + against + abstain (yes / no), = option + abstain (a choice, its picks = option; an election,
    -- each candidate at most option, together at most option x seats and at least option). The confirmed totals go into the round's
    -- `closed` event as PaperCounts (VoteFinishApply). Sets: entry { EntryID, State pending | confirmed }.
    DECLARE mysession, myclub, myentry, mypendby, myprop INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mysecret, myseats TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfinished, mypaperdone DATETIME DEFAULT NULL;
    DECLARE mypapervoters, myrows, mydistinct, mybadrow, myvalid, mya, myb, myc, myopt, myabst, mypicks, mymaxpick, mynegative INT DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE mykey, mypendkey MEDIUMTEXT DEFAULT NULL;
    DECLARE mypendballots, mypendinvalid INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyPaperTotals: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyRoundDesk`(_UserID, _VoteID, mysession, myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT v.`Secret` INTO mysecret FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    IF mysecret = 0 THEN
        SELECT 118278 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT p.`ProposalID`, p.`Kind`, p.`Seats` INTO myprop, mykind, myseats FROM `VoteProposals` p WHERE p.`VoteID` = _VoteID ORDER BY p.`Seq` LIMIT 1;
    IF _Counts IS NULL OR JSON_TYPE(_Counts) <> 'ARRAY' OR IFNULL(_Ballots, 0) < IFNULL(_Invalid, 0) THEN
        SELECT 118281 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmTotals`;
    CREATE TEMPORARY TABLE `tmpAsmTotals` (
        `ProposalID` int NULL,
        `Answer`     varchar(10) COLLATE utf8mb4_unicode_ci NULL,
        `OptionID`   int NULL,
        `Votes`      int NULL
    ) ENGINE=MEMORY;
    INSERT INTO `tmpAsmTotals` (`ProposalID`, `Answer`, `OptionID`, `Votes`)
        SELECT j.`P`, j.`A`, IFNULL(j.`O`, 0), j.`V`
        FROM JSON_TABLE(_Counts, '$[*]' COLUMNS (`P` INT PATH '$[0]', `A` VARCHAR(10) PATH '$[1]', `O` INT PATH '$[2]', `V` INT PATH '$[3]')) j;
    SELECT COUNT(*), COUNT(DISTINCT t.`Answer`, t.`OptionID`),
           IFNULL(SUM(t.`ProposalID` IS NULL OR t.`ProposalID` <> myprop OR t.`Votes` IS NULL OR t.`Answer` IS NULL), 0),
           IFNULL(SUM(t.`Votes` < 0), 0)
        INTO myrows, mydistinct, mybadrow, mynegative FROM `tmpAsmTotals` t;
    -- answers this kind does not have, picks of somebody else's option
    IF mybadrow = 0 THEN
        SELECT COUNT(*) INTO mybadrow FROM `tmpAsmTotals` t
            WHERE (mykind = 'yes_no' AND (t.`Answer` NOT IN ('for', 'against', 'abstain') OR t.`OptionID` <> 0))
               OR (mykind <> 'yes_no' AND t.`Answer` NOT IN ('option', 'abstain', 'pick'))
               OR (mykind <> 'yes_no' AND t.`Answer` IN ('option', 'abstain') AND t.`OptionID` <> 0)
               OR (t.`Answer` = 'pick' AND NOT EXISTS (SELECT 1 FROM `VoteOptions` o WHERE o.`ProposalID` = myprop AND o.`OptionID` = t.`OptionID`));
    END IF;
    SELECT IFNULL(SUM(IF(t.`Answer` = 'for', t.`Votes`, 0)), 0), IFNULL(SUM(IF(t.`Answer` = 'against', t.`Votes`, 0)), 0),
           IFNULL(SUM(IF(t.`Answer` = 'abstain', t.`Votes`, 0)), 0), IFNULL(SUM(IF(t.`Answer` = 'option', t.`Votes`, 0)), 0),
           IFNULL(SUM(IF(t.`Answer` = 'pick', t.`Votes`, 0)), 0), IFNULL(MAX(IF(t.`Answer` = 'pick', t.`Votes`, 0)), 0)
        INTO mya, myb, myabst, myopt, mypicks, mymaxpick FROM `tmpAsmTotals` t;
    SET myvalid = IFNULL(_Ballots, 0) - IFNULL(_Invalid, 0);
    IF myrows <> mydistinct OR mybadrow > 0 OR mynegative > 0
       OR (mykind = 'yes_no' AND mya + myb + myabst <> myvalid)
       OR (mykind = 'choice' AND (myopt + myabst <> myvalid OR mypicks <> myopt))
       OR (mykind = 'election' AND (myopt + myabst <> myvalid OR mymaxpick > myopt OR mypicks > myopt * myseats OR mypicks < myopt)) THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpAsmTotals`;
        SELECT 118281 AS exit_code; LEAVE MyProc;
    END IF;
    SET SESSION group_concat_max_len = 16777216;
    SELECT GROUP_CONCAT(CONCAT('[', t.`ProposalID`, ',"', t.`Answer`, '",', t.`OptionID`, ',', t.`Votes`, ']')
                        ORDER BY t.`ProposalID`, t.`Answer`, t.`OptionID` SEPARATOR ',')
        INTO mykey FROM `tmpAsmTotals` t WHERE t.`Votes` > 0;
    SET mykey = CONCAT('[', IFNULL(mykey, ''), ']');
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmTotals`;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`FinishedAt` INTO myfinished FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    SELECT r.`PaperDoneAt`, r.`PaperVoters` INTO mypaperdone, mypapervoters FROM `AssemblyRounds` r WHERE r.`VoteID` = _VoteID;
    IF myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypaperdone IS NOT NULL OR EXISTS (SELECT 1 FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = _VoteID AND e.`Kind` = 'totals' AND e.`Status` = 'confirmed') THEN
        ROLLBACK;
        SELECT 118282 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Ballots > mypapervoters THEN
        ROLLBACK;
        SELECT 118281 AS exit_code; LEAVE MyProc;
    END IF;
    SET myentry = 0;
    SELECT e.`EntryID`, e.`EnteredByUserID`, e.`ChoicesKey`, e.`Ballots`, e.`Invalid` INTO myentry, mypendby, mypendkey, mypendballots, mypendinvalid
        FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = _VoteID AND e.`Kind` = 'totals' AND e.`Status` = 'pending'
        ORDER BY e.`EntryID` LIMIT 1 FOR UPDATE;
    IF IFNULL(myentry, 0) = 0 THEN
        INSERT INTO `AssemblyPaperEntries` (`VoteID`, `Kind`, `MemberID`, `ChoicesKey`, `Ballots`, `Invalid`, `Status`, `EnteredByUserID`, `EnteredByName`, `EnteredAt`)
            VALUES (_VoteID, 'totals', NULL, mykey, _Ballots, _Invalid, 'pending', _UserID, IFNULL(myname, ''), UTC_TIMESTAMP());
        SET myentry = LAST_INSERT_ID();
        COMMIT;
        SELECT 'entry' AS _set, myentry AS `EntryID`, 'pending' AS `State`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(mypendby, 0) = _UserID THEN
        ROLLBACK;
        SELECT 118279 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT (mypendkey = mykey AND mypendballots = _Ballots AND mypendinvalid = _Invalid) THEN
        ROLLBACK;
        SELECT 118280 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `AssemblyPaperEntries` e SET e.`Status` = 'confirmed', e.`ConfirmedByUserID` = _UserID, e.`ConfirmedByName` = IFNULL(myname, ''),
                                       e.`ConfirmedAt` = UTC_TIMESTAMP()
        WHERE e.`EntryID` = myentry;
    COMMIT;
    SELECT 'entry' AS _set, myentry AS `EntryID`, 'confirmed' AS `State`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
