USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryEntrySave`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryEntrySave`(
    IN _UserID         INT UNSIGNED,
    IN _ClubID         INT UNSIGNED,
    IN _EntryID        INT UNSIGNED,      -- 0 = a new entry typed by hand
    IN _AccountID      INT UNSIGNED,      -- a new one: the cash box (in / out), a transfer's FROM account
    IN _ToAccountID    INT UNSIGNED,      -- a new transfer's TO account
    IN _EntryDate      DATE,
    IN _Kind           VARCHAR(8),        -- in | out | transfer
    IN _AmountCents    BIGINT,
    IN _Type           VARCHAR(20),       -- NULL = unchanged (a correction); 'transfer' on a suggested bank expense = a withdrawal
    IN _Description    VARCHAR(300),      -- NULL = unchanged
    IN _PartnerName    VARCHAR(140),      -- NULL = unchanged
    IN _OibSet         TINYINT UNSIGNED,  -- 1 = the partner's OIB below is set (NULL clears it); 0 = unchanged
    IN _PartnerOibEnc  VARCHAR(200),
    IN _PartnerOibHash CHAR(64),
    IN _DocumentNo     VARCHAR(60),       -- NULL = unchanged
    IN _MemberID       INT UNSIGNED,      -- NULL = unchanged, 0 = none
    IN _LinkEntryID    INT UNSIGNED       -- a suggested expense typed 'transfer': the hand-typed transfer it is (0 = find / make)
)
MyProc:BEGIN
    -- AN ENTRY TYPED BY HAND, OR A CORRECTION (PLAN §4.14 steps 2-5, §5.12; task 22): THE TREASURER OR THE PRESIDENT.
    -- A NEW ENTRY is a CASH entry (in / out on the cash box, with an ACTIVE type of its direction) or a TRANSFER between the
    -- cash box and one of the club's bank accounts (no type). A BANK ENTRY IS NEVER TYPED: it comes from the statement (117923).
    -- The day: not in the future, not before the account's opening, NOT IN A CLOSED MONTH (117927: pick an open day). The cash
    -- document's number comes with it (TreasuryEntryInsert).
    -- A CORRECTION, only while the entry's month is open and it is neither storno'd nor a storno: the type (not of a payment's
    -- entry: it is the fee plan's), the description, the partner and the OIB, the bill's number, the member (not of a payment's).
    -- The amount, the day, the accounts and the kind never change (117932): a mistake there is a storno and a new entry.
    -- A SUGGESTED EXPENSE of a bank line becomes booked when it gets its type; typed 'transfer' it becomes the withdrawal into
    -- the cash box (TreasuryLineEntryMake: a hand-typed one linked, else made from the line).
    -- Each save answers the cash box's days below zero from the entry's day on: THE APP WARNS, it does not refuse.
    -- Audited by the controller (treasury.entry-add / treasury.entry-edit).
    -- Codes: 117001 | 117002 | 117401 | 117003 | 117004 | 117921 no such entry of this club | 117922 not an account of the club |
    --        117923 a bank entry comes from the statement | 117924 not a type of that direction | 117925 the amount |
    --        117926 the day | 117927 a closed month | 117928 a transfer is between the cash box and a bank account |
    --        117929 storno'd / a storno | 117930 a payment's entry | 117932 that does not change | 117937 not a member of the club |
    --        117942 that transfer does not fit the line | 117949.
    -- Sets: entry { EntryID, ... }, cash { NegativeDays, FirstNegativeDay, LowestCents }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mycash, myacc, mytoacc, myentry, myline, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(8) DEFAULT '';
    DECLARE mystatus, mysource VARCHAR(10) DEFAULT '';
    DECLARE mytype VARCHAR(20) DEFAULT '';
    DECLARE myamount BIGINT DEFAULT 0;
    DECLARE myday, myopendate, mytoopendate DATE DEFAULT NULL;
    DECLARE myopening BIGINT DEFAULT 0;
    DECLARE myof, myby INT UNSIGNED DEFAULT 0;
    DECLARE mylocked TINYINT UNSIGNED DEFAULT 0;
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubTreasuryEntrySave: ', IFNULL(@myerr, '')), 100));
        SELECT 117949 AS exit_code;
    END;
    CALL `TreasuryAccess`(_UserID, _ClubID, 1, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccountsEnsure`(_ClubID);
    SET mycash = IFNULL((SELECT a.`AccountID` FROM `TreasuryAccounts` a WHERE a.`ClubID` = _ClubID AND a.`Kind` = 'cash' LIMIT 1), 0);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    IF _MemberID IS NOT NULL AND _MemberID > 0 AND NOT EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID AND m.`ClubID` = _ClubID) THEN
        SELECT 117937 AS exit_code; LEAVE MyProc;
    END IF;

    IF IFNULL(_EntryID, 0) = 0 THEN
        -- ===== A NEW ENTRY, BY HAND =====
        SET mykind = IFNULL(_Kind, '');
        SET myacc = IFNULL(_AccountID, 0), mytoacc = IFNULL(_ToAccountID, 0);
        IF mykind NOT IN ('in', 'out', 'transfer') THEN
            SELECT 117932 AS exit_code; LEAVE MyProc;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM `TreasuryAccounts` a WHERE a.`AccountID` = myacc AND a.`ClubID` = _ClubID)
                OR (mykind = 'transfer' AND NOT EXISTS (SELECT 1 FROM `TreasuryAccounts` a WHERE a.`AccountID` = mytoacc AND a.`ClubID` = _ClubID)) THEN
            SELECT 117922 AS exit_code; LEAVE MyProc;
        END IF;
        IF mykind IN ('in', 'out') AND myacc <> mycash THEN
            SELECT 117923 AS exit_code; LEAVE MyProc;
        END IF;
        IF mykind = 'transfer' AND (myacc = mytoacc OR (myacc <> mycash AND mytoacc <> mycash)) THEN
            SELECT 117928 AS exit_code; LEAVE MyProc;
        END IF;
        IF IFNULL(_AmountCents, 0) < 1 OR _AmountCents > 100000000 THEN
            SELECT 117925 AS exit_code; LEAVE MyProc;
        END IF;
        SET mytype = IF(mykind = 'transfer', '', IFNULL(_Type, ''));
        IF mykind <> 'transfer' AND NOT EXISTS (SELECT 1 FROM `TreasuryTypes` t WHERE t.`Direction` = mykind AND t.`Code` = mytype AND t.`Active` = 1) THEN
            SELECT 117924 AS exit_code; LEAVE MyProc;
        END IF;
        CALL `TreasuryAccountOpening`(myacc, myopening, myopendate);
        IF mykind = 'transfer' THEN
            CALL `TreasuryAccountOpening`(mytoacc, myopening, mytoopendate);
        END IF;
        IF _EntryDate IS NULL OR _EntryDate > mytoday OR _EntryDate < DATE_SUB(mytoday, INTERVAL 10 YEAR)
                OR (myopendate IS NOT NULL AND _EntryDate < myopendate) OR (mytoopendate IS NOT NULL AND _EntryDate < mytoopendate) THEN
            SELECT 117926 AS exit_code; LEAVE MyProc;
        END IF;
        IF EXISTS (SELECT 1 FROM `MonthClosings` mc WHERE mc.`AccountID` IN (myacc, mytoacc) AND mc.`Month` >= DATE_FORMAT(_EntryDate, '%Y%m')) THEN
            SELECT 117927 AS exit_code; LEAVE MyProc;
        END IF;
        START TRANSACTION;
        CALL `TreasuryEntryInsert`(_ClubID, myacc, NULLIF(mytoacc, 0), _EntryDate, mykind, _AmountCents, mytype, 'booked', 'hand', _Description, _PartnerName,
            IF(IFNULL(_OibSet, 0) = 1, _PartnerOibEnc, NULL), IF(IFNULL(_OibSet, 0) = 1, _PartnerOibHash, NULL), _DocumentNo, NULLIF(_MemberID, 0), NULL, NULL, NULL,
            _UserID, mybyname, myentry);
        COMMIT;
    ELSE
        -- ===== A CORRECTION =====
        SELECT e.`AccountID`, IFNULL(e.`ToAccountID`, 0), e.`Kind`, e.`AmountCents`, e.`EntryDate`, e.`Type`, e.`Status`, e.`Source`, IFNULL(e.`TransactionID`, 0),
               IFNULL(e.`StornoOfEntryID`, 0), IFNULL(e.`StornoByEntryID`, 0), IFNULL(e.`MemberID`, 0)
            INTO myacc, mytoacc, mykind, myamount, myday, mytype, mystatus, mysource, myline, myof, myby, mymember
            FROM `TreasuryEntries` e WHERE e.`EntryID` = _EntryID AND e.`ClubID` = _ClubID LIMIT 1;
        IF IFNULL(myacc, 0) = 0 THEN
            SELECT 117921 AS exit_code; LEAVE MyProc;
        END IF;
        IF myof > 0 OR myby > 0 THEN
            SELECT 117929 AS exit_code; LEAVE MyProc;
        END IF;
        IF EXISTS (SELECT 1 FROM `MonthClosings` mc WHERE mc.`AccountID` IN (myacc, mytoacc) AND mc.`Month` >= DATE_FORMAT(myday, '%Y%m')) THEN
            SELECT 117927 AS exit_code; LEAVE MyProc;
        END IF;
        IF (_Kind IS NOT NULL AND _Kind <> '' AND _Kind <> mykind) OR (_AmountCents IS NOT NULL AND _AmountCents <> myamount)
                OR (_EntryDate IS NOT NULL AND _EntryDate <> myday) OR (IFNULL(_AccountID, 0) > 0 AND _AccountID <> myacc)
                OR (IFNULL(_ToAccountID, 0) > 0 AND _ToAccountID <> mytoacc) THEN
            SELECT 117932 AS exit_code; LEAVE MyProc;
        END IF;
        IF mysource = 'payment' AND ((_Type IS NOT NULL AND _Type <> mytype) OR (_MemberID IS NOT NULL AND IFNULL(_MemberID, 0) <> mymember)) THEN
            SELECT 117930 AS exit_code; LEAVE MyProc;
        END IF;
        IF _Type = 'transfer' THEN
            -- a suggested expense of an outgoing line: the withdrawal into the cash box
            IF NOT (mysource = 'bank_line' AND mykind = 'out' AND mystatus = 'suggested' AND myline > 0) THEN
                SELECT 117932 AS exit_code; LEAVE MyProc;
            END IF;
            START TRANSACTION;
            CALL `TreasuryLineEntryMake`(myline, 'transfer', IFNULL(_LinkEntryID, 0), _UserID, mybyname, myentry, mycode);
            IF mycode <> 0 THEN
                ROLLBACK;
                SELECT mycode AS exit_code; LEAVE MyProc;
            END IF;
            COMMIT;
        ELSE
            IF _Type IS NOT NULL AND _Type <> mytype THEN
                IF mykind = 'transfer' OR NOT EXISTS (SELECT 1 FROM `TreasuryTypes` t WHERE t.`Direction` = mykind AND t.`Code` = _Type AND t.`Active` = 1) THEN
                    SELECT 117924 AS exit_code; LEAVE MyProc;
                END IF;
            END IF;
            START TRANSACTION;
            UPDATE `TreasuryEntries` SET
                   `Type` = IF(_Type IS NULL OR mykind = 'transfer', `Type`, _Type),
                   `Status` = IF(`Status` = 'suggested' AND IF(_Type IS NULL, `Type`, _Type) <> '', 'booked', `Status`),
                   `Description` = IF(_Description IS NULL, `Description`, LEFT(TRIM(_Description), 300)),
                   `PartnerName` = IF(_PartnerName IS NULL, `PartnerName`, LEFT(TRIM(_PartnerName), 140)),
                   `PartnerOibEnc` = IF(IFNULL(_OibSet, 0) = 1, NULLIF(_PartnerOibEnc, ''), `PartnerOibEnc`),
                   `PartnerOibHash` = IF(IFNULL(_OibSet, 0) = 1, NULLIF(_PartnerOibHash, ''), `PartnerOibHash`),
                   `DocumentNo` = IF(_DocumentNo IS NULL, `DocumentNo`, LEFT(TRIM(_DocumentNo), 60)),
                   `MemberID` = IF(_MemberID IS NULL, `MemberID`, NULLIF(_MemberID, 0)),
                   `UpdatedByUserID` = _UserID, `UpdatedByName` = IFNULL(mybyname, ''), `UpdatedAt` = NOW()
                WHERE `EntryID` = _EntryID;
            COMMIT;
            SET myentry = _EntryID;
        END IF;
    END IF;

    SELECT 'entry' AS _set, e.`EntryID`, e.`ClubID`, e.`AccountID`, e.`ToAccountID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, e.`Kind`, e.`AmountCents`,
        e.`Type`, e.`Status`, e.`Source`, e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`, e.`TransactionID`
        FROM `TreasuryEntries` e WHERE e.`EntryID` = myentry;
    CALL `TreasuryCashDaysFill`(mycash);
    SELECT 'cash' AS _set, CAST(COUNT(*) AS UNSIGNED) AS `NegativeDays`, DATE_FORMAT(MIN(d.`Day`), '%Y-%m-%d') AS `FirstNegativeDay`, MIN(d.`BalanceCents`) AS `LowestCents`
        FROM `tmpTreasDays` d WHERE d.`BalanceCents` < 0;
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasDays`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
