USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BankLineMatch`;
DELIMITER $$
CREATE PROCEDURE `BankLineMatch`(
    IN  _TransactionID INT UNSIGNED,
    IN  _ByUserID      INT UNSIGNED,     -- who imported (an exact match is made in nobody's name: no click)
    IN  _ByName        VARCHAR(101),
    OUT _Status        VARCHAR(12)       -- the line's status after
)
MyProc:BEGIN
    -- MATCHING ONE BANK LINE (PLAN §4.5 step 2; task 14) -- ONE PROC PER LINE, called for every new
    -- incoming line by ClubStatementImport and again by ClubStatementRematch / ClubBankLineReopen,
    -- INSIDE THEIR TRANSACTION. In this order:
    --   1. EXACT: our HR01 reference was found (statementRules.ts findFeeReference: the structured
    --      field or TYPED INTO THE DESCRIPTION; hyphens and spaces ignored) with a VALID control digit,
    --      it names exactly one live charge of the club, the charge is open or partly paid and the
    --      line's amount IS WHAT IS STILL OPEN on it -> MATCHED, NO CLICK (BankLinePay, kind exact).
    --      Not for a line whose match was undone once (AutoOff): it only suggests.
    --   2. MEMBER FOUND, CHARGE NOT, OR THE AMOUNT DIFFERS: the reference named a charge that is paid
    --      or of another amount (Why chargePaid / chargeClosed / amountDiffers), or only its P1 -- the
    --      member number -- finds a member (a wrong control digit: wrongDigit; a period or plan not
    --      issued: noCharge) -> SUGGESTED for that member: the named charge first, then the oldest open
    --      charges, the rest a credit (BankAllocationDefault).
    --   3. NO REFERENCE (or it found nobody): a PayerHint of the payer's IBAN (hintIban), else of the
    --      payer's folded name (hintName); else ONE member whose full name is in the description
    --      (nameInText); else the payer is ONE member's payer contact or the member themself
    --      (payerContact) -> SUGGESTED, never automatic. Several members -> unmatched with
    --      Candidates (at most 5) for the treasurer to pick from.
    --   4. NOTHING -> UNMATCHED.
    -- An outgoing line is `outgoing` and gets its suggested expense entry (task 22: TreasuryLineEntryMake);
    -- a line already matched, not a fee or ignored is left as it is. Internal: selects nothing; safe inside a cursor loop.
    DECLARE myclub, mymember, mycharge, mynamed, mychmember, mypayment INT UNSIGNED DEFAULT 0;
    DECLARE mydir VARCHAR(4) DEFAULT '';
    DECLARE mystatus, mychstatus, mykind VARCHAR(12) DEFAULT '';
    DECLARE mywhy VARCHAR(16) DEFAULT '';
    DECLARE myamount, myopen, myrest BIGINT DEFAULT 0;
    DECLARE myref VARCHAR(30) DEFAULT '';
    DECLARE myvalid, myautooff TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrefno INT UNSIGNED DEFAULT NULL;
    DECLARE myrefperiod CHAR(6) DEFAULT '';
    DECLARE myrefplan SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE myfamilyno, mylinked INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mykey VARCHAR(140) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '';
    DECLARE myparty VARCHAR(140) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '';
    DECLARE mydesc VARCHAR(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '';
    DECLARE mycount INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myjson, mycands JSON DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Status = '';
    SELECT t.`ClubID`, t.`Direction`, t.`Status`, t.`AmountCents`, t.`RefFound`, t.`RefValid`, t.`RefMemberNo`, t.`RefPeriod`, t.`RefPlanNo`,
           IFNULL(t.`PartyIbanHash`, ''), t.`PartyNameKey`, TRIM(t.`PartyName`), t.`Description`, t.`AutoOff`, IFNULL(t.`RefFamilyNo`, 0)
        INTO myclub, mydir, mystatus, myamount, myref, myvalid, myrefno, myrefperiod, myrefplan, myhash, mykey, myparty, mydesc, myautooff, myfamilyno
        FROM `BankTransactions` t WHERE t.`TransactionID` = _TransactionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    IF mystatus IN ('matched', 'not_fee', 'ignored') THEN
        SET _Status = mystatus; LEAVE MyProc;
    END IF;
    IF mydir = 'out' THEN
        UPDATE `BankTransactions` SET `Status` = 'outgoing' WHERE `TransactionID` = _TransactionID;
        -- task 22: its SUGGESTED expense in the treasury, at once (nothing when it has its entry already)
        CALL `TreasuryLineEntryMake`(_TransactionID, 'auto', 0, _ByUserID, _ByName, mypayment, mycode);
        -- task 77: a credit paid back by bank (a prepared refund of this amount) is this line: its entry is the refund's
        CALL `CreditRefundLineLink`(_TransactionID, 0, _ByUserID, _ByName, mylinked);
        SET _Status = 'outgoing'; LEAVE MyProc;
    END IF;

    -- task 77: A FAMILY SLIP'S REFERENCE (P1 = 0, the slip's number): its charges, oldest due first; exact = paid with no click
    IF myfamilyno > 0 THEN
        CALL `BankLineFamilyMatch`(_TransactionID, _ByUserID, _ByName, _Status);
        IF _Status <> '' THEN
            LEAVE MyProc;
        END IF;
    END IF;

    -- 1. the reference names a charge
    IF myref <> '' AND myvalid = 1 THEN
        SET mycount = (SELECT COUNT(*) FROM `Charges` ch
                       WHERE ch.`ClubID` = myclub AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` <> 'cancelled'
                         AND REPLACE(REPLACE(ch.`Reference`, '-', ''), ' ', '') = REPLACE(REPLACE(myref, '-', ''), ' ', ''));
        IF mycount = 1 THEN
            SELECT ch.`ChargeID`, ch.`MemberID`, ch.`Status`, CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED)
                INTO mycharge, mychmember, mychstatus, myopen
                FROM `Charges` ch
                WHERE ch.`ClubID` = myclub AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` <> 'cancelled'
                  AND REPLACE(REPLACE(ch.`Reference`, '-', ''), ' ', '') = REPLACE(REPLACE(myref, '-', ''), ' ', '')
                LIMIT 1;
            SET mymember = mychmember, mykind = 'member';
            IF mychstatus IN ('open', 'partly') THEN
                SET mynamed = mycharge;
                IF myopen = myamount AND myautooff = 0 THEN
                    CALL `BankLinePay`(_TransactionID, mymember, JSON_ARRAY(JSON_OBJECT('ChargeID', mycharge, 'AmountCents', myamount)), 'exact',
                        _ByUserID, _ByName, 1, mypayment, mycode);
                    IF mycode = 0 THEN
                        SET _Status = 'matched'; LEAVE MyProc;
                    END IF;
                END IF;
                SET mywhy = IF(myopen = myamount, 'manualOnly', 'amountDiffers');
            ELSE
                SET mywhy = IF(mychstatus = 'paid', 'chargePaid', 'chargeClosed');
            END IF;
        END IF;
    END IF;

    -- 2. only P1, the member number, finds a member (a wrong digit, a period or plan not issued)
    IF mymember = 0 AND myrefno IS NOT NULL THEN
        SET mymember = IFNULL((SELECT m.`MemberID` FROM `ClubMembers` m WHERE m.`ClubID` = myclub AND m.`MemberNo` = myrefno LIMIT 1), 0);
        IF mymember > 0 THEN
            SET mynamed = IFNULL((SELECT ch.`ChargeID` FROM `Charges` ch
                                  WHERE ch.`MemberID` = mymember AND ch.`Period` = myrefperiod AND ch.`PlanNo` = IFNULL(myrefplan, 65535)
                                    AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly') LIMIT 1), 0);
            SET mywhy = IF(myvalid = 1, 'noCharge', 'wrongDigit'), mykind = 'member';
        END IF;
    END IF;

    -- 3. no reference: who this payer paid for before, a member's name in the text, a payer contact
    IF mymember = 0 AND myhash <> '' THEN
        SET mycount = (SELECT COUNT(DISTINCT h.`MemberID`) FROM `PayerHints` h WHERE h.`ClubID` = myclub AND h.`IbanHash` = myhash);
        IF mycount = 1 THEN
            SET mymember = (SELECT h.`MemberID` FROM `PayerHints` h WHERE h.`ClubID` = myclub AND h.`IbanHash` = myhash LIMIT 1);
            SET mywhy = 'hintIban', mykind = 'hint';
        ELSEIF mycount > 1 THEN
            SET mycands = (SELECT JSON_ARRAYAGG(x.`MemberID`) FROM (SELECT h.`MemberID` FROM `PayerHints` h WHERE h.`ClubID` = myclub AND h.`IbanHash` = myhash
                                                                    GROUP BY h.`MemberID` ORDER BY MAX(h.`LastAt`) DESC LIMIT 5) x);
        END IF;
    END IF;
    IF mymember = 0 AND mycands IS NULL AND mykey <> '' THEN
        SET mycount = (SELECT COUNT(DISTINCT h.`MemberID`) FROM `PayerHints` h WHERE h.`ClubID` = myclub AND h.`NameKey` = mykey);
        IF mycount = 1 THEN
            SET mymember = (SELECT h.`MemberID` FROM `PayerHints` h WHERE h.`ClubID` = myclub AND h.`NameKey` = mykey LIMIT 1);
            SET mywhy = 'hintName', mykind = 'hint';
        ELSEIF mycount > 1 THEN
            SET mycands = (SELECT JSON_ARRAYAGG(x.`MemberID`) FROM (SELECT h.`MemberID` FROM `PayerHints` h WHERE h.`ClubID` = myclub AND h.`NameKey` = mykey
                                                                    GROUP BY h.`MemberID` ORDER BY MAX(h.`LastAt`) DESC LIMIT 5) x);
        END IF;
    END IF;
    IF mymember = 0 AND mycands IS NULL AND mydesc <> '' THEN
        SET mycount = (SELECT COUNT(*) FROM `ClubMembers` m
                       WHERE m.`ClubID` = myclub AND CHAR_LENGTH(m.`Name`) > 1 AND CHAR_LENGTH(m.`Surname`) > 1
                         AND (LOCATE(CONCAT(m.`Name`, ' ', m.`Surname`), mydesc) > 0 OR LOCATE(CONCAT(m.`Surname`, ' ', m.`Name`), mydesc) > 0));
        IF mycount = 1 THEN
            SET mymember = (SELECT m.`MemberID` FROM `ClubMembers` m
                            WHERE m.`ClubID` = myclub AND CHAR_LENGTH(m.`Name`) > 1 AND CHAR_LENGTH(m.`Surname`) > 1
                              AND (LOCATE(CONCAT(m.`Name`, ' ', m.`Surname`), mydesc) > 0 OR LOCATE(CONCAT(m.`Surname`, ' ', m.`Name`), mydesc) > 0) LIMIT 1);
            SET mywhy = 'nameInText', mykind = 'name';
        ELSEIF mycount > 1 THEN
            SET mycands = (SELECT JSON_ARRAYAGG(x.`MemberID`) FROM (SELECT m.`MemberID` FROM `ClubMembers` m
                            WHERE m.`ClubID` = myclub AND CHAR_LENGTH(m.`Name`) > 1 AND CHAR_LENGTH(m.`Surname`) > 1
                              AND (LOCATE(CONCAT(m.`Name`, ' ', m.`Surname`), mydesc) > 0 OR LOCATE(CONCAT(m.`Surname`, ' ', m.`Name`), mydesc) > 0)
                            ORDER BY m.`MemberNo` LIMIT 5) x);
        END IF;
    END IF;
    IF mymember = 0 AND mycands IS NULL AND CHAR_LENGTH(myparty) > 3 THEN
        SET mycount = (SELECT COUNT(DISTINCT m.`MemberID`) FROM `ClubMembers` m
                       LEFT JOIN `MemberContacts` k ON k.`MemberID` = m.`MemberID` AND k.`Name` <> ''
                       WHERE m.`ClubID` = myclub AND m.`LeftDate` IS NULL
                         AND (k.`Name` = myparty OR CONCAT(SUBSTRING_INDEX(k.`Name`, ' ', -1), ' ', SUBSTRING_INDEX(k.`Name`, ' ', 1)) = myparty
                              OR CONCAT(m.`Name`, ' ', m.`Surname`) = myparty OR CONCAT(m.`Surname`, ' ', m.`Name`) = myparty));
        IF mycount = 1 THEN
            SET mymember = (SELECT m.`MemberID` FROM `ClubMembers` m
                            LEFT JOIN `MemberContacts` k ON k.`MemberID` = m.`MemberID` AND k.`Name` <> ''
                            WHERE m.`ClubID` = myclub AND m.`LeftDate` IS NULL
                              AND (k.`Name` = myparty OR CONCAT(SUBSTRING_INDEX(k.`Name`, ' ', -1), ' ', SUBSTRING_INDEX(k.`Name`, ' ', 1)) = myparty
                                   OR CONCAT(m.`Name`, ' ', m.`Surname`) = myparty OR CONCAT(m.`Surname`, ' ', m.`Name`) = myparty) LIMIT 1);
            SET mywhy = 'payerContact', mykind = 'name';
        ELSEIF mycount > 1 THEN
            SET mycands = (SELECT JSON_ARRAYAGG(x.`MemberID`) FROM (SELECT DISTINCT m.`MemberID`, m.`MemberNo` FROM `ClubMembers` m
                            LEFT JOIN `MemberContacts` k ON k.`MemberID` = m.`MemberID` AND k.`Name` <> ''
                            WHERE m.`ClubID` = myclub AND m.`LeftDate` IS NULL
                              AND (k.`Name` = myparty OR CONCAT(SUBSTRING_INDEX(k.`Name`, ' ', -1), ' ', SUBSTRING_INDEX(k.`Name`, ' ', 1)) = myparty
                                   OR CONCAT(m.`Name`, ' ', m.`Surname`) = myparty OR CONCAT(m.`Surname`, ' ', m.`Name`) = myparty)
                            ORDER BY m.`MemberNo` LIMIT 5) x);
        END IF;
    END IF;

    -- 4. the suggestion, or nothing
    IF mymember > 0 THEN
        CALL `BankAllocationDefault`(mymember, mynamed, myamount, myjson, myrest);
        UPDATE `BankTransactions` SET `Status` = 'suggested', `MatchKind` = mykind, `SuggestMemberID` = mymember, `SuggestChargeID` = NULLIF(mynamed, 0),
               `Suggestion` = JSON_OBJECT('Allocations', myjson, 'CreditCents', myrest, 'Why', mywhy, 'Candidates', JSON_ARRAY())
            WHERE `TransactionID` = _TransactionID;
        SET _Status = 'suggested';
    ELSE
        UPDATE `BankTransactions` SET `Status` = 'unmatched', `MatchKind` = '', `SuggestMemberID` = NULL, `SuggestChargeID` = NULL,
               `Suggestion` = IF(mycands IS NULL, NULL, JSON_OBJECT('Allocations', JSON_ARRAY(), 'CreditCents', myamount, 'Why', 'several', 'Candidates', mycands))
            WHERE `TransactionID` = _TransactionID;
        SET _Status = 'unmatched';
    END IF;
END $$

DELIMITER ;
