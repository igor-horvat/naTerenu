USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PaymentGroupMake`;
DELIMITER $$
CREATE PROCEDURE `PaymentGroupMake`(
    IN  _ClubID         INT UNSIGNED,
    IN  _Method         VARCHAR(6),     -- bank | cash
    IN  _AmountCents    INT UNSIGNED,
    IN  _PaidOn         DATE,
    IN  _TransactionID  INT UNSIGNED,   -- bank: the line; cash: NULL
    IN  _FamilySlipID   INT UNSIGNED,   -- the family slip it came with (NULL for cash)
    IN  _CreditMemberID INT UNSIGNED,   -- whose credit _CreditCents is
    IN  _CreditCents    BIGINT,
    IN  _PayerName      VARCHAR(140),
    IN  _Note           VARCHAR(300),
    IN  _TakenByUserID  INT UNSIGNED,
    IN  _TakenByName    VARCHAR(101),
    IN  _ByUserID       INT UNSIGNED,
    IN  _ByName         VARCHAR(101),
    OUT _GroupID        INT UNSIGNED,
    OUT _Code           INT             -- 0 | 117641 the parts do not add up | PaymentMake's
)
MyProc:BEGIN
    -- MONEY THAT CAME ONCE FOR SEVERAL MEMBERS (task 77, PLAN §4.22 steps 2 and 7; internal, inside the caller's transaction):
    -- reads tmpFamilySplit (MemberID, ChargeID, AmountCents). ONE PaymentGroups row, then ONE PAYMENT PER MEMBER through
    -- PaymentMake (the one place a payment is made: its allocations checked, the charges, the credit rule) carrying the group;
    -- the credit's rest on _CreditMemberID's payment. Cash: THE GROUP has the confirmation's number (one for the family: no
    -- gaps). The treasury: ONE set of entries for the group (TreasuryGroupHook: one per income type; cash = one uplatnica).
    DECLARE mymember, mypayment INT UNSIGNED DEFAULT 0;
    DECLARE mysum, mycents BIGINT DEFAULT 0;
    DECLARE myno INT UNSIGNED DEFAULT NULL;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE myjson JSON DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _GroupID = 0, _Code = 0;
    SET mysum = IFNULL((SELECT SUM(s.`AmountCents`) FROM `tmpFamilySplit` s), 0);
    IF IFNULL(_AmountCents, 0) = 0 OR IFNULL(_CreditCents, 0) < 0 OR mysum + IFNULL(_CreditCents, 0) <> _AmountCents
       OR (IFNULL(_CreditCents, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`MemberID` = _CreditMemberID AND m.`ClubID` = _ClubID)) THEN
        SET _Code = 117641; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpGroupMembers`;
    CREATE TEMPORARY TABLE `tmpGroupMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY, `Cents` BIGINT NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpGroupMembers` (`MemberID`, `Cents`) SELECT s.`MemberID`, SUM(s.`AmountCents`) FROM `tmpFamilySplit` s GROUP BY s.`MemberID`;
    IF IFNULL(_CreditCents, 0) > 0 THEN
        INSERT INTO `tmpGroupMembers` (`MemberID`, `Cents`) VALUES (_CreditMemberID, _CreditCents)
            ON DUPLICATE KEY UPDATE `Cents` = `Cents` + _CreditCents;
    END IF;
    IF _Method = 'cash' THEN
        SET myyear = YEAR(_PaidOn);
        CALL `CashNumberNext`(_ClubID, myyear, 'confirmation', myno);
    END IF;
    INSERT INTO `PaymentGroups` (`ClubID`, `Method`, `AmountCents`, `PaidOn`, `TransactionID`, `FamilySlipID`, `CreditMemberID`, `PayerName`, `Note`,
            `TakenByUserID`, `TakenByName`, `ConfirmationYear`, `ConfirmationNo`, `CreatedByUserID`, `CreatedByName`)
        VALUES (_ClubID, _Method, _AmountCents, _PaidOn, NULLIF(_TransactionID, 0), NULLIF(_FamilySlipID, 0), IF(IFNULL(_CreditCents, 0) > 0, _CreditMemberID, NULL),
            LEFT(IFNULL(_PayerName, ''), 140), LEFT(IFNULL(_Note, ''), 300), _TakenByUserID, IFNULL(_TakenByName, ''), myyear, myno, _ByUserID, IFNULL(_ByName, ''));
    SET _GroupID = LAST_INSERT_ID();
    SET mymember = IFNULL((SELECT MIN(g.`MemberID`) FROM `tmpGroupMembers` g), 0);
    WHILE mymember > 0 DO
        SET mycents = IFNULL((SELECT g.`Cents` FROM `tmpGroupMembers` g WHERE g.`MemberID` = mymember), 0);
        SET myjson = IFNULL((SELECT JSON_ARRAYAGG(JSON_OBJECT('ChargeID', s.`ChargeID`, 'AmountCents', s.`AmountCents`)) FROM `tmpFamilySplit` s
                             WHERE s.`MemberID` = mymember AND s.`AmountCents` > 0), JSON_ARRAY());
        IF mycents > 0 THEN
            CALL `PaymentMake`(_ClubID, mymember, _Method, mycents, _PaidOn, _TransactionID, _PayerName, _Note, _TakenByUserID, _TakenByName, myjson,
                _ByUserID, _ByName, _GroupID, mypayment, _Code);
            IF _Code <> 0 THEN
                DROP TEMPORARY TABLE IF EXISTS `tmpGroupMembers`;
                LEAVE MyProc;
            END IF;
        END IF;
        SET mymember = IFNULL((SELECT MIN(g.`MemberID`) FROM `tmpGroupMembers` g WHERE g.`MemberID` > mymember), 0);
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpGroupMembers`;
    CALL `TreasuryGroupHook`(_GroupID);
    IF IFNULL(_FamilySlipID, 0) > 0 THEN
        UPDATE `FamilySlips` SET `UsedAt` = IFNULL(`UsedAt`, NOW()) WHERE `FamilySlipID` = _FamilySlipID;
    END IF;
END $$

DELIMITER ;
