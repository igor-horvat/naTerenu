USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerCostAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerCostAdd`(
    IN _UserID      INT UNSIGNED,
    IN _VolunteerID INT UNSIGNED,
    IN _ActionID    INT UNSIGNED,      -- the action the cost was for (0 = none named)
    IN _Kind        VARCHAR(10),       -- travel | lodging | food | training | other
    IN _AmountCents BIGINT,
    IN _Day         DATE,
    IN _DocumentNo  VARCHAR(60),       -- the bill's or the ticket's number (required: a cost is paid back against a document)
    IN _Description VARCHAR(300)       -- '' = made from the kind and the action
)
MyProc:BEGIN
    -- A VOLUNTEER'S COST PAID BACK IN CASH (PLAN §4.28 step 7, §4.14; Zakon o volonterstvu čl. 15(2); task 83): the president or the
    -- treasurer (TreasuryAccess write) pays out of the cash box -- ONE Blagajna entry through the one writer TreasuryEntryInsert: 'out',
    -- type `volunteer`, an isplatnica with its number, the volunteer as the partner (a member's record as the member), the bill's
    -- number -- and the VolunteerCosts row of its kind for the yearly report. A COST IS NEVER A REWARD: only these five kinds, against a
    -- document; the undo is the entry's storno in Blagajna (the report leaves it out). Paid by bank: ClubVolunteerCostLink.
    -- Audited by the controller (volunteers.cost). POST /volunteers/:id/costs.
    -- Codes: TreasuryAccess's (117001, 117002, the plan's, 117003, 117004) | 118303 | 118329 the kind, the amount, the document or the
    -- action | 117926 the day | 117927 a closed month | 117010. Sets: cost { CostID, EntryID, CashDocNo }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myvol, mymember, mycash, myentry, mycost INT UNSIGNED DEFAULT 0;
    DECLARE myopening BIGINT DEFAULT 0;
    DECLARE myopendate DATE DEFAULT NULL;
    DECLARE myvname VARCHAR(101) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE mydesc VARCHAR(300) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerCostAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT v.`VolunteerID`, v.`ClubID`, IFNULL(v.`MemberID`, 0), LEFT(TRIM(CONCAT(v.`Name`, ' ', v.`Surname`)), 101)
        INTO myvol, myclub, mymember, myvname FROM `Volunteers` v WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
    IF IFNULL(myvol, 0) = 0 THEN
        SELECT 118303 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccess`(_UserID, myclub, 1, mycode);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 118303, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('travel', 'lodging', 'food', 'training', 'other') OR IFNULL(_AmountCents, 0) < 1 OR _AmountCents > 10000000
       OR CHAR_LENGTH(TRIM(IFNULL(_DocumentNo, ''))) < 1 THEN
        SELECT 118329 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_ActionID, 0) > 0 THEN
        SELECT a.`Title` INTO mytitle FROM `VolunteerActions` a INNER JOIN `VolunteerSignups` s ON s.`ActionID` = a.`ActionID` AND s.`VolunteerID` = myvol
            WHERE a.`ActionID` = _ActionID AND a.`ClubID` = myclub LIMIT 1;
        IF IFNULL(mytitle, '') = '' THEN
            SELECT 118329 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    CALL `TreasuryAccountsEnsure`(myclub);
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = myclub AND a.`Kind` = 'cash' LIMIT 1), 0);
    CALL `TreasuryAccountOpening`(mycash, myopening, myopendate);
    IF _Day IS NULL OR _Day > mytoday OR _Day < mytoday - INTERVAL 2 YEAR OR (myopendate IS NOT NULL AND _Day < myopendate) THEN
        SELECT 117926 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `MonthClosings` mc WHERE mc.`AccountID` = mycash AND mc.`Month` >= DATE_FORMAT(_Day, '%Y%m')) THEN
        SELECT 117927 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SET mydesc = IF(CHAR_LENGTH(TRIM(IFNULL(_Description, ''))) > 0, LEFT(TRIM(_Description), 300),
                    LEFT(CONCAT('Naknada troška volontera (', ELT(FIELD(_Kind, 'travel', 'lodging', 'food', 'training', 'other'), 'prijevoz', 'smještaj', 'prehrana',
                                'edukacija', 'ostalo'), ')', IF(mytitle <> '', CONCAT(': ', mytitle), '')), 300));
    START TRANSACTION;
    CALL `TreasuryEntryInsert`(myclub, mycash, NULL, _Day, 'out', _AmountCents, 'volunteer', 'booked', 'hand', mydesc, IFNULL(myvname, ''),
        NULL, NULL, LEFT(TRIM(_DocumentNo), 60), NULLIF(mymember, 0), NULL, NULL, NULL, _UserID, mybyname, myentry);
    IF IFNULL(myentry, 0) = 0 THEN
        ROLLBACK;
        SELECT 117010 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `VolunteerCosts` (`ClubID`, `VolunteerID`, `ActionID`, `EntryID`, `Kind`, `AddedByUserID`, `AddedByName`, `AddedAt`)
        VALUES (myclub, myvol, NULLIF(_ActionID, 0), myentry, _Kind, _UserID, IFNULL(mybyname, ''), UTC_TIMESTAMP());
    SET mycost = LAST_INSERT_ID();
    COMMIT;
    SELECT 'cost' AS _set, mycost AS `CostID`, e.`EntryID`, e.`ClubID`, e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `EntryDate`
        FROM `TreasuryEntries` e WHERE e.`EntryID` = myentry;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
