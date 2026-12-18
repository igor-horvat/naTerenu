USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BankAllocationDefault`;
DELIMITER $$
CREATE PROCEDURE `BankAllocationDefault`(
    IN  _MemberID      INT UNSIGNED,
    IN  _NamedChargeID INT UNSIGNED,     -- the charge the line's reference named (0 = none)
    IN  _AmountCents   BIGINT UNSIGNED,
    OUT _Allocations   JSON,             -- [{ "ChargeID": n, "AmountCents": n }, ...]
    OUT _RestCents     BIGINT            -- what is left: the member's credit
)
MyProc:BEGIN
    -- WHERE A MEMBER'S MONEY GOES WHEN NOBODY PICKED (PLAN §4.5 step 2: "the money goes to the named
    -- charge first, then to that member's oldest open charges, and what is left becomes the member's
    -- credit"; task 14) -- THE one rule, for a suggestion (BankLineMatch: what accepting would pay),
    -- for accepting it (ClubBankLineAccept: worked out again NOW, so a charge paid meanwhile is not
    -- paid twice) and for a member picked by hand without charges (ClubBankLineAssign). Open = a fee
    -- or an opening debt, open or partly paid; the oldest = by due date, then by id.
    -- Internal: selects nothing; safe inside a cursor loop.
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycharge INT UNSIGNED DEFAULT 0;
    DECLARE myopen, myamt, myleft BIGINT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT ch.`ChargeID`, CAST(ch.`AmountCents` AS SIGNED) - CAST(ch.`PaidCents` AS SIGNED)
        FROM `Charges` ch
        WHERE ch.`MemberID` = _MemberID AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly') AND ch.`AmountCents` > ch.`PaidCents`
        ORDER BY (ch.`ChargeID` = IFNULL(_NamedChargeID, 0)) DESC, ch.`DueDate`, ch.`ChargeID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _Allocations = JSON_ARRAY(), myleft = CAST(IFNULL(_AmountCents, 0) AS SIGNED);
    OPEN mycur;
    myloop: LOOP
        IF myleft <= 0 THEN
            LEAVE myloop;
        END IF;
        FETCH mycur INTO mycharge, myopen;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        SET myamt = LEAST(myleft, myopen);
        IF myamt > 0 THEN
            SET _Allocations = JSON_ARRAY_APPEND(_Allocations, '$', JSON_OBJECT('ChargeID', mycharge, 'AmountCents', myamt));
            SET myleft = myleft - myamt;
        END IF;
    END LOOP;
    CLOSE mycur;
    SET _RestCents = myleft;
END $$

DELIMITER ;
