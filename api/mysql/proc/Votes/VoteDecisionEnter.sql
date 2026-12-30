USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteDecisionEnter`;
DELIMITER $$
CREATE PROCEDURE `VoteDecisionEnter`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED,
    IN _Text   TEXT                -- the result in words (votes.controller builds it from the counted result: voteCount.ts decisionText)
)
MyProc:BEGIN
    -- THE VOTE'S DECISION INTO THE CLUB'S REGISTER (task 81; PLAN §4.26 step 6, §4.15). The president or the secretary
    -- (VoteBoardAccess: any other caller 118231, the treasurer 118226), ClubWriteCheck; only once counted (118261; cancelled 118265),
    -- once per vote (118262; UK_Decisions_Vote). ONE TRANSACTION, the vote's row locked: the register's next number of the year
    -- (DecisionNumberNext: no gaps), the Decisions row -- the vote's body (assembly, board, supervisory), its day (the Zagreb day it was
    -- counted), "Elektroničko glasanje N/Y" as the session, members see an assembly's (the board's and the supervisory board's: the
    -- board), VoteID, and A VOTE WITHOUT THE STATUTE CLAUSE GOES IN AS A CONSULTATION (Consultation 1, its title starting
    -- "Savjetovanje: ") --, Votes.DecisionID and the chain's `decision` event. Like every decision, never edited (a correction is a
    -- new decision: task 24).
    -- Sets: decision { DecisionID, Year, Number, Consultation }, tickAlerts (VoteTick's, if it counted the vote just now).
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub, mylock, mydec, myno, myseq, myvno INT UNSIGNED DEFAULT 0;
    DECLARE myyear, myvyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE myfinished DATETIME DEFAULT NULL;
    DECLARE mybinding TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybody VARCHAR(20) DEFAULT '';
    DECLARE mytitle VARCHAR(200) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myday DATE DEFAULT NULL;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerrno = MYSQL_ERRNO;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('VoteDecisionEnter: error ', IFNULL(@myerrno, 0)));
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
    IF CHAR_LENGTH(TRIM(IFNULL(_Text, ''))) < 3 THEN
        SELECT 118221 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteTick`(_VoteID);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`VoteID` INTO mylock FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    SELECT v.`Status`, v.`FinishedAt`, v.`DecisionID`, v.`Binding`, v.`Body`, v.`Title`, v.`No`, v.`Year`
        INTO mystate, myfinished, mydec, mybinding, mybody, mytitle, myvno, myvyear
        FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    IF mystate = 'cancelled' THEN
        ROLLBACK;
        SELECT 118265 AS exit_code; LEAVE MyProc;
    END IF;
    -- task 82: a session itself decides nothing (its rounds do: each round's result is entered like a vote's)
    IF EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Mode` = 'session') THEN
        ROLLBACK;
        SELECT 118263 AS exit_code; LEAVE MyProc;
    END IF;
    IF myfinished IS NULL THEN
        ROLLBACK;
        SELECT 118261 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(mydec, 0) > 0 THEN
        ROLLBACK;
        SELECT 118262 AS exit_code; LEAVE MyProc;
    END IF;
    SET myday = DATE(CONVERT_TZ(myfinished, 'UTC', 'Europe/Zagreb'));
    SET myyear = YEAR(myday);
    CALL `DecisionNumberNext`(myclub, myyear, myno);
    INSERT INTO `Decisions` (`ClubID`, `Year`, `Number`, `Body`, `SessionDate`, `Session`, `Title`, `Text`, `Visibility`, `PollID`,
                             `ReplacesDecisionID`, `ReplaceKind`, `EnteredByUserID`, `EnteredByName`, `EnteredByRole`, `EnteredAt`,
                             `VoteID`, `Consultation`)
        VALUES (myclub, myyear, myno, mybody, myday, CONCAT('Elektroničko glasanje ', myvno, '/', myvyear),
                LEFT(IF(mybinding = 1, mytitle, CONCAT('Savjetovanje: ', mytitle)), 200), TRIM(_Text),
                IF(mybody = 'assembly', 'members', 'board'), NULL, NULL, '', _UserID, IFNULL(myname, ''), myrole, UTC_TIMESTAMP(),
                _VoteID, IF(mybinding = 1, 0, 1));
    SET mydec = LAST_INSERT_ID();
    UPDATE `Votes` v SET v.`DecisionID` = mydec WHERE v.`VoteID` = _VoteID;
    CALL `VoteChainAdd`(_VoteID, 'decision', CAST(JSON_OBJECT('DecisionID', mydec, 'Year', myyear, 'Number', myno,
                                                              'Consultation', IF(mybinding = 1, 0, 1)) AS CHAR CHARACTER SET utf8mb4), myseq, myhash);
    COMMIT;
    SELECT 'decision' AS _set, mydec AS `DecisionID`, myyear AS `Year`, myno AS `Number`, IF(mybinding = 1, 0, 1) AS `Consultation`;
    SELECT 'tickAlerts' AS _set, a.`NotificationID`, a.`UserID`, a.`Type`, a.`RefID`, a.`Message`, a.`Push` FROM `tmpVoteTickAlerts` a;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
