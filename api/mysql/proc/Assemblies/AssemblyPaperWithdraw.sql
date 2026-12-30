USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyPaperWithdraw`;
DELIMITER $$
CREATE PROCEDURE `AssemblyPaperWithdraw`(
    IN _UserID  INT UNSIGNED,
    IN _EntryID INT UNSIGNED
)
MyProc:BEGIN
    -- A PAPER ENTRY TAKEN BACK (task 82; PLAN §4.27 step 2): a first entry that waits for the second person (a typing mistake, or the
    -- two did not agree), or a secret round's confirmed totals before "Papir je unesen". A public ballot confirmed by two people is
    -- a cast (VoteCasts): final, like a phone's (118282). The desk of the entry's round; the round not counted (118270), its paper
    -- not done (118282). The row stays, Status withdrawn. Sets: entry { EntryID, State }.
    DECLARE myround, mysession, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mykind, mystate VARCHAR(10) DEFAULT '';
    DECLARE myfinished, mypaperdone DATETIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyPaperWithdraw: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    SELECT e.`VoteID` INTO myround FROM `AssemblyPaperEntries` e WHERE e.`EntryID` = _EntryID LIMIT 1;
    IF IFNULL(myround, 0) = 0 THEN
        SELECT 118267 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyRoundDesk`(_UserID, myround, mysession, myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT v.`FinishedAt` INTO myfinished FROM `Votes` v WHERE v.`VoteID` = myround FOR UPDATE;
    SELECT r.`PaperDoneAt` INTO mypaperdone FROM `AssemblyRounds` r WHERE r.`VoteID` = myround;
    SELECT e.`Kind`, e.`Status` INTO mykind, mystate FROM `AssemblyPaperEntries` e WHERE e.`EntryID` = _EntryID FOR UPDATE;
    IF myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypaperdone IS NOT NULL OR mystate = 'withdrawn' OR (mystate = 'confirmed' AND mykind = 'ballot') THEN
        ROLLBACK;
        SELECT 118282 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `AssemblyPaperEntries` e SET e.`Status` = 'withdrawn' WHERE e.`EntryID` = _EntryID;
    COMMIT;
    SELECT 'entry' AS _set, _EntryID AS `EntryID`, 'withdrawn' AS `State`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
