USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberSlipGet`;
DELIMITER $$
CREATE PROCEDURE `MemberSlipGet`(
    IN _UserID   INT UNSIGNED,
    IN _ChargeID INT UNSIGNED
)
MyProc:BEGIN
    -- "PLATI" IN THE APP (PLAN §4.4 step 5; task 13): one charge's slip for who acts for the member --
    -- MEMBERFEESACCESSCHECK decides (the member, a guardian, a helper ONLY as the named payer).
    -- The payer printed on it is THE CALLER (who is about to pay), with the member's address -- not
    -- for a helper, who never sees the child's address. A club in setup shows nothing (as the card).
    -- What the slip prints is the view SlipCharges'; State is its SlipState (only 'open' is payable:
    -- the API draws the barcode and the PDF only then).
    -- Codes: 117501 no such charge / member of yours | 117302 a helper who is not the payer.
    -- Sets: slip { State, ChargeID, ClubID, MemberID, Kind, PlanName, Period, AmountCents, PaidCents, OpenCents, DueDate,
    --       Model, Reference, MemberNo, MemberName, MemberSurname, ClubName, RecipientName, RecipientStreet, RecipientCity,
    --       Iban, PayerName, PayerStreet, PayerCity, Level }.
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mycan TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclubstatus VARCHAR(10) DEFAULT '';
    SET mymember = IFNULL((SELECT ch.`MemberID` FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID LIMIT 1), 0);
    IF mymember = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberFeesAccessCheck`(_UserID, mymember, mycan, mylevel);
    IF mylevel = '' THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycan = 0 THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    SET myclubstatus = IFNULL((SELECT c.`Status` FROM `Charges` ch INNER JOIN `Clubs` c ON c.`ClubID` = ch.`ClubID` WHERE ch.`ChargeID` = _ChargeID LIMIT 1), '');
    IF myclubstatus NOT IN ('active', 'paused') THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'slip' AS _set, v.`SlipState` AS `State`, v.`ChargeID`, v.`ClubID`, v.`MemberID`, v.`Kind`, v.`PlanName`, v.`Period`,
        v.`AmountCents`, v.`PaidCents`, v.`OpenCents`, v.`DueDate`, v.`Model`, v.`Reference`, v.`MemberNo`, v.`MemberName`, v.`MemberSurname`,
        v.`ClubName`, v.`RecipientName`, v.`RecipientStreet`, v.`RecipientCity`, v.`Iban`,
        TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `PayerName`,
        IF(mylevel = 'helper', '', v.`MemberAddress`) AS `PayerStreet`,
        IF(mylevel = 'helper', '', TRIM(CONCAT(v.`MemberPostalCode`, ' ', v.`MemberCity`))) AS `PayerCity`,
        mylevel AS `Level`
        FROM `SlipCharges` v INNER JOIN `Users` u ON u.`UserID` = _UserID
        WHERE v.`ChargeID` = _ChargeID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
