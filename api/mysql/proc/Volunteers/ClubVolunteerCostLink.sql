USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerCostLink`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerCostLink`(
    IN _UserID      INT UNSIGNED,
    IN _EntryID     INT UNSIGNED,      -- a Blagajna expense of type `volunteer` (a statement's line typed so, or one typed by hand)
    IN _VolunteerID INT UNSIGNED,
    IN _ActionID    INT UNSIGNED,      -- 0 = none named
    IN _Kind        VARCHAR(10),       -- travel | lodging | food | training | other
    IN _DocumentNo  VARCHAR(60)        -- the bill's number when the entry has none yet ('' = keep the entry's)
)
MyProc:BEGIN
    -- A COST PAID BY BANK, NAMED (PLAN §4.28 step 7; task 83): the treasurer typed the statement's outgoing line `volunteer` in
    -- Blagajna; here the president or the treasurer says whose cost it was and of which kind (the report counts only linked ones).
    -- The entry must be the club's, 'out', booked, type `volunteer`, not a storno nor stornoed, not linked yet (118330); it must
    -- carry a document number (the bill's, given here when it has none: 118329). Audited by the controller (volunteers.cost_link).
    -- POST /volunteers/:id/costs/link.
    -- Codes: TreasuryAccess's | 118303 | 118330 | 118329 | 117010. Sets: cost { CostID, EntryID }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myvol, myentry, mycost INT UNSIGNED DEFAULT 0;
    DECLARE mydoc VARCHAR(60) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerCostLink: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT v.`VolunteerID`, v.`ClubID` INTO myvol, myclub FROM `Volunteers` v WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
    IF IFNULL(myvol, 0) = 0 THEN
        SELECT 118303 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccess`(_UserID, myclub, 1, mycode);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 118303, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    SELECT e.`EntryID`, e.`DocumentNo` INTO myentry, mydoc FROM `TreasuryEntries` e
        WHERE e.`EntryID` = _EntryID AND e.`ClubID` = myclub AND e.`Kind` = 'out' AND e.`Status` = 'booked' AND e.`Type` = 'volunteer'
          AND e.`StornoOfEntryID` IS NULL AND e.`StornoByEntryID` IS NULL
          AND NOT EXISTS (SELECT 1 FROM `VolunteerCosts` c WHERE c.`EntryID` = e.`EntryID`) LIMIT 1;
    IF IFNULL(myentry, 0) = 0 THEN
        SELECT 118330 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('travel', 'lodging', 'food', 'training', 'other')
       OR (CHAR_LENGTH(TRIM(IFNULL(mydoc, ''))) = 0 AND CHAR_LENGTH(TRIM(IFNULL(_DocumentNo, ''))) = 0) THEN
        SELECT 118329 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ActionID, 0) > 0 THEN
        SELECT a.`Title` INTO mytitle FROM `VolunteerActions` a INNER JOIN `VolunteerSignups` s ON s.`ActionID` = a.`ActionID` AND s.`VolunteerID` = myvol
            WHERE a.`ActionID` = _ActionID AND a.`ClubID` = myclub LIMIT 1;
        IF IFNULL(mytitle, '') = '' THEN
            SELECT 118329 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    IF CHAR_LENGTH(TRIM(IFNULL(mydoc, ''))) = 0 THEN
        UPDATE `TreasuryEntries` e SET e.`DocumentNo` = LEFT(TRIM(_DocumentNo), 60), e.`UpdatedByUserID` = _UserID, e.`UpdatedByName` = IFNULL(mybyname, ''),
                e.`UpdatedAt` = NOW()
            WHERE e.`EntryID` = myentry;
    END IF;
    INSERT INTO `VolunteerCosts` (`ClubID`, `VolunteerID`, `ActionID`, `EntryID`, `Kind`, `AddedByUserID`, `AddedByName`, `AddedAt`)
        VALUES (myclub, myvol, NULLIF(_ActionID, 0), myentry, _Kind, _UserID, IFNULL(mybyname, ''), UTC_TIMESTAMP());
    SET mycost = LAST_INSERT_ID();
    COMMIT;
    SELECT 'cost' AS _set, mycost AS `CostID`, myentry AS `EntryID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
