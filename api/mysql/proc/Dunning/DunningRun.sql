USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DunningRun`;
DELIMITER $$
CREATE PROCEDURE `DunningRun`(
    IN _Day    DATE,              -- the daily job's day, Zagreb's ("as of" in the code profile)
    IN _ClubID INT UNSIGNED       -- 0 = every club (the daily step); one club for a test
)
MyProc:BEGIN
    -- REMINDERS, A STEP OF THE DAILY JOB (PLAN §4.6 step 2, §5.5, §5.11; task 15; iZgrada's dunning.step):
    -- for every ACTIVE club with an open fee, DunningCandidatesFill says which charges reached a step
    -- today and why the others did not; each 'due' charge gets ONE DunningSent row PER PAYER, queued for
    -- the worker (DunningMessageWorker: one message per payer and child -- the alert and push, the mail
    -- with the slip and the card). NOTHING IS SENT HERE.
    -- ONCE PER STEP: a (charge, step, round) that has a row is 'sent' in the candidates, and the INSERT
    -- checks it again under the club's row lock (UK_DunningSent_Once is the net), so a second run of the
    -- day -- or any later day -- adds nothing for that step.
    -- THE STOPS (the candidates' rule): a club that may not send to parents (setup, paused, closed: not
    -- even taken here, and ClubSendCheck again in the candidates); THE LAST STATEMENT IMPORT MORE THAN 10
    -- DAYS OLD (or none with a bank account) -- the whole club waits; a paused member; a charge paid on
    -- the day; cancelled / written off / paid charges are never candidates.
    -- Each club is its own transaction; one club's error does not stop the others.
    -- Sets: summary { Clubs, Messages (rows made), Charges, Stopped (clubs), Failed }, clubs [{ ClubID,
    --       Stop, LastImportAt, Made, Due, Sent, Paused, PaidToday, NoPayer, Stopped }].
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mystop VARCHAR(16) DEFAULT '';
    DECLARE mylast DATETIME DEFAULT NULL;
    DECLARE mymade, mycharges INT UNSIGNED DEFAULT 0;
    DECLARE myclubs, mymessages, mychargesall, mystopped, myfailed INT UNSIGNED DEFAULT 0;
    DECLARE myerror TINYINT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT c.`ClubID` FROM `Clubs` c
        WHERE c.`Status` = 'active' AND (IFNULL(_ClubID, 0) = 0 OR c.`ClubID` = _ClubID)
          AND EXISTS (SELECT 1 FROM `Charges` ch WHERE ch.`ClubID` = c.`ClubID` AND ch.`Kind` IN ('fee', 'opening')
                      AND ch.`Status` IN ('open', 'partly') AND ch.`DueDate` <= _Day + INTERVAL 30 DAY)
        ORDER BY c.`ClubID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        SET myerror = 1;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('DunningRun: ', IFNULL(@myerr, '')), 100));
    END;
    IF _Day IS NULL THEN
        SELECT 117010 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningRun`;
    CREATE TEMPORARY TABLE `tmpDunningRun` (
        `ClubID` INT UNSIGNED NOT NULL PRIMARY KEY, `Stop` VARCHAR(16) NOT NULL, `LastImportAt` DATETIME NULL,
        `Made` INT UNSIGNED NOT NULL DEFAULT 0, `Due` INT UNSIGNED NOT NULL DEFAULT 0, `Sent` INT UNSIGNED NOT NULL DEFAULT 0,
        `Paused` INT UNSIGNED NOT NULL DEFAULT 0, `PaidToday` INT UNSIGNED NOT NULL DEFAULT 0, `NoPayer` INT UNSIGNED NOT NULL DEFAULT 0,
        `Stopped` INT UNSIGNED NOT NULL DEFAULT 0, `Failed` TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myclub;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        SET myclubs = myclubs + 1, myerror = 0, mymade = 0, mycharges = 0;
        CALL `DunningCandidatesFill`(myclub, _Day);
        SET mydone = 0;
        SET mystop = IFNULL((SELECT k.`Stop` FROM `tmpDunningClub` k LIMIT 1), 'notActive');
        SET mylast = (SELECT k.`LastImportAt` FROM `tmpDunningClub` k LIMIT 1);
        INSERT INTO `tmpDunningRun` (`ClubID`, `Stop`, `LastImportAt`, `Due`, `Sent`, `Paused`, `PaidToday`, `NoPayer`, `Stopped`)
            SELECT myclub, mystop, mylast, IFNULL(SUM(t.`Status` = 'due'), 0), IFNULL(SUM(t.`Status` = 'sent'), 0), IFNULL(SUM(t.`Status` = 'paused'), 0),
                   IFNULL(SUM(t.`Status` = 'paidToday'), 0), IFNULL(SUM(t.`Status` = 'noPayer'), 0), IFNULL(SUM(t.`Status` = 'stopped'), 0)
            FROM `tmpDunning` t;
        IF mystop <> '' THEN
            SET mystopped = mystopped + 1;
        ELSEIF myerror = 0 AND EXISTS (SELECT 1 FROM `tmpDunning` t WHERE t.`Status` = 'due') THEN
            START TRANSACTION;
            SELECT 1 INTO @mylock FROM `Clubs` WHERE `ClubID` = myclub FOR UPDATE;
            SET mydone = 0;
            INSERT IGNORE INTO `DunningSent` (`ClubID`, `MemberID`, `ChargeID`, `StepKey`, `Round`, `RunDay`, `DaysFromDue`, `OpenCents`, `PayerUserID`, `Via`,
                                              `Push`, `Email`, `WithSlip`, `WithCard`, `State`)
                SELECT myclub, t.`MemberID`, t.`ChargeID`, t.`StepKey`, t.`Round`, _Day, t.`Days`, t.`OpenCents`, p.`UserID`, p.`Via`,
                       t.`Push`, t.`Email`, t.`WithSlip`, t.`WithCard`, 'queued'
                FROM `tmpDunning` t
                INNER JOIN `tmpDunningPayers` p ON p.`MemberID` = t.`MemberID`
                WHERE t.`Status` = 'due'
                  AND NOT EXISTS (SELECT 1 FROM `DunningSent` s WHERE s.`ChargeID` = t.`ChargeID` AND s.`StepKey` = t.`StepKey` AND s.`Round` = t.`Round`);
            SET mymade = ROW_COUNT();
            IF myerror = 0 THEN
                COMMIT;
                SET mycharges = (SELECT COUNT(*) FROM `tmpDunning` t WHERE t.`Status` = 'due');
                SET mymessages = mymessages + GREATEST(mymade, 0), mychargesall = mychargesall + mycharges;
                UPDATE `tmpDunningRun` SET `Made` = GREATEST(mymade, 0) WHERE `ClubID` = myclub;
            END IF;
        END IF;
        IF myerror = 1 THEN
            SET myfailed = myfailed + 1;
            UPDATE `tmpDunningRun` SET `Failed` = 1, `Made` = 0 WHERE `ClubID` = myclub;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunning`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningClub`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningPayers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningSteps`;
    SELECT 'summary' AS _set, myclubs AS `Clubs`, mymessages AS `Messages`, mychargesall AS `Charges`, mystopped AS `Stopped`, myfailed AS `Failed`;
    SELECT 'clubs' AS _set, r.`ClubID`, r.`Stop`, r.`LastImportAt`, r.`Made`, r.`Due`, r.`Sent`, r.`Paused`, r.`PaidToday`, r.`NoPayer`, r.`Stopped`, r.`Failed`
        FROM `tmpDunningRun` r ORDER BY r.`ClubID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpDunningRun`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
