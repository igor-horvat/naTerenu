USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SlipPublicGet`;
DELIMITER $$
CREATE PROCEDURE `SlipPublicGet`(
    IN _TokenHash CHAR(64)       -- SHA-256 of the link's token (the API hashes it; the token is never stored)
)
MyProc:BEGIN
    -- THE SLIP BY LINK, WITH NO ACCOUNT (PLAN §1.5 `/u/<token>`, §4.4 steps 6-7; task 13): the slip of
    -- ONE charge for ONE payer -- the mailed link's. While the charge is open: everything the slip
    -- prints (the payer is the one it was mailed to). Once it is PAID, CANCELLED, WRITTEN OFF or
    -- REPLACED (cancelled and issued again, or its amount changed: a new slip went out) the link is
    -- dead and says so -- only the state and the club's name, nothing about the member. The first
    -- read stamps LinkOpenedAt (the treasurer sees "otvoreno"). No list of people, ever (PLAN §5.12).
    -- Codes: 117625 no such link (a 404: unknown, or the payer's account was erased).
    -- Sets: slip { State, ClubName, ... MemberSlipGet's printed columns when State = 'open' }.
    DECLARE myslip, mycharge, mypayer INT UNSIGNED DEFAULT 0;
    DECLARE myreplaced DATETIME DEFAULT NULL;
    DECLARE mystate VARCHAR(12) DEFAULT '';
    DECLARE myhelper TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    IF IFNULL(_TokenHash, '') NOT REGEXP '^[0-9a-f]{64}$' THEN
        SELECT 117625 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT s.`SlipID`, s.`ChargeID`, s.`PayerUserID`, s.`ReplacedAt` INTO myslip, mycharge, mypayer, myreplaced
        FROM `Slips` s WHERE s.`TokenHash` = _TokenHash LIMIT 1;
    IF IFNULL(myslip, 0) = 0 OR IFNULL(mypayer, 0) = 0 THEN
        SELECT 117625 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Slips` SET `LinkOpenedAt` = NOW() WHERE `SlipID` = myslip AND `LinkOpenedAt` IS NULL;
    SELECT IF(myreplaced IS NOT NULL, 'replaced', v.`SlipState`) INTO mystate FROM `SlipCharges` v WHERE v.`ChargeID` = mycharge LIMIT 1;
    IF mystate <> 'open' THEN
        SELECT 'slip' AS _set, mystate AS `State`, v.`ClubName` FROM `SlipCharges` v WHERE v.`ChargeID` = mycharge;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    SET myhelper = IF(EXISTS (SELECT 1 FROM `SlipCharges` v INNER JOIN `Guardians` g ON g.`ChildPersonID` = v.`PersonID`
                              WHERE v.`ChargeID` = mycharge AND g.`AdultUserID` = mypayer AND g.`EndedAt` IS NULL AND g.`Level` = 'helper'), 1, 0);
    SELECT 'slip' AS _set, mystate AS `State`, v.`ChargeID`, v.`ClubID`, v.`MemberID`, v.`Kind`, v.`PlanName`, v.`Period`,
        v.`AmountCents`, v.`PaidCents`, v.`OpenCents`, v.`DueDate`, v.`Model`, v.`Reference`, v.`MemberNo`, v.`MemberName`, v.`MemberSurname`,
        v.`ClubName`, v.`RecipientName`, v.`RecipientStreet`, v.`RecipientCity`, v.`Iban`,
        TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `PayerName`,
        IF(myhelper = 1, '', v.`MemberAddress`) AS `PayerStreet`,
        IF(myhelper = 1, '', TRIM(CONCAT(v.`MemberPostalCode`, ' ', v.`MemberCity`))) AS `PayerCity`,
        u.`LangID`
        FROM `SlipCharges` v INNER JOIN `Users` u ON u.`UserID` = mypayer
        WHERE v.`ChargeID` = mycharge;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
