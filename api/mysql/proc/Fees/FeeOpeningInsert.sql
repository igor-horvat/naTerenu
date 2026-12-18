USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FeeOpeningInsert`;
DELIMITER $$
CREATE PROCEDURE `FeeOpeningInsert`(
    IN  _MemberID    INT UNSIGNED,
    IN  _Kind        VARCHAR(8),     -- debt | credit
    IN  _AmountCents INT UNSIGNED,
    IN  _OnDate      DATE,           -- the day the balance is of; NULL = today
    IN  _ByUserID    INT UNSIGNED,
    IN  _ByName      VARCHAR(101),
    OUT _Code        INT,            -- 0 = written
    OUT _ChargeID    INT UNSIGNED
)
MyProc:BEGIN
    -- ONE MEMBER'S OPENING BALANCE (PLAN §4.3 step 5: "when a club starts mid-season, one opening
    -- charge or credit per member"; task 12) -- the one place it is written; called by
    -- ClubOpeningSet (by hand) and ClubOpeningsApply (the small Excel) INSIDE THEIR TRANSACTION.
    --   debt    a Charges row Kind 'opening': owed like any charge, with a reference whose plan
    --           number is 0 (HR01 <member>-<YYYYMM>-0<K>), due on its day
    --   credit  Kind 'opening_credit': the club owes the member; no reference. The card shows it
    --           as a credit; task 14 lets it pay the next charges (PLAN §4.3 step 6).
    -- AT MOST ONE LIVE OPENING PER MEMBER, either kind (117617: cancel the old one first). Not
    -- for a member who left (117614). An opening DEBT gets its slips (task 13: SlipsMakeForCharge,
    -- an active club with a default account only). Internal: selects nothing; the caller checked its caller.
    DECLARE myclub, mymemberno INT UNSIGNED DEFAULT 0;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE myon DATE DEFAULT IFNULL(_OnDate, CURDATE());
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE myref VARCHAR(22) DEFAULT NULL;
    DECLARE myslips INT UNSIGNED DEFAULT 0;
    DECLARE myslipwhy VARCHAR(12) DEFAULT '';
    DECLARE mycredit INT UNSIGNED DEFAULT 0;
    SET _Code = 0, _ChargeID = 0;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    SET mymemberno = IFNULL((SELECT m.`MemberNo` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    SET myleft = (SELECT m.`LeftDate` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1);
    IF myclub = 0 THEN
        SET _Code = 117501; LEAVE MyProc;
    END IF;
    IF myleft IS NOT NULL THEN
        SET _Code = 117614; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('debt', 'credit') OR IFNULL(_AmountCents, 0) = 0 OR _AmountCents > 100000000
            OR myon > CURDATE() OR myon < '2000-01-01' THEN
        SET _Code = 117618; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Charges` ch WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('opening', 'opening_credit') AND ch.`Live` = 1) THEN
        SET _Code = 117617; LEAVE MyProc;
    END IF;
    SET myperiod = DATE_FORMAT(myon, '%Y%m');
    IF _Kind = 'debt' THEN
        CALL `FeeReference`(mymemberno, myperiod, 0, myref);
        IF myref IS NULL THEN
            SET _Code = 117619; LEAVE MyProc;
        END IF;
    END IF;
    INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `BaseCents`, `AmountCents`, `DueDate`,
            `EntryDate`, `Model`, `Reference`, `Status`, `IssuedByUserID`, `IssuedByName`)
        VALUES (myclub, _MemberID, IF(_Kind = 'debt', 'opening', 'opening_credit'), 0, '', 'other', myperiod, _AmountCents, _AmountCents, myon,
            myon, IF(_Kind = 'debt', 'HR01', ''), IFNULL(myref, ''), 'open', _ByUserID, IFNULL(_ByName, ''));
    SET _ChargeID = LAST_INSERT_ID();
    -- task 14: a credit pays the member's open charges; a debt is paid by a credit the member has
    -- (MemberCreditApply) -- before the slip, so a debt paid in full gets none.
    CALL `MemberCreditApply`(_MemberID, _ByUserID, _ByName, mycredit);
    IF _Kind = 'debt' THEN
        CALL `SlipsMakeForCharge`(_ChargeID, 0, myslips, myslipwhy);
    END IF;
END $$

DELIMITER ;
