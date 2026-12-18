USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSlipSampleGet`;
DELIMITER $$
CREATE PROCEDURE `ClubSlipSampleGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- "A CHECK BEFORE PARENTS HEAR OF IT" FOR THE SLIPS (PLAN §3.1 step 10: "in setup the board sees
    -- everything the parents will get (... a sample slip ...) and nothing is sent"; task 13): THE
    -- BOARD (the president, the treasurer, the secretary), in any status. What a sample slip prints
    -- of the club: the recipient exactly as the bank has it, the address, the DEFAULT ACCOUNT (NULL =
    -- none: srv says what is missing), and a plan to show (the first active plan, else nothing: the
    -- API makes up "Članarina"). The member on the sample is MADE UP ("Luka H.", member number 0, so
    -- its reference matches nobody). Writes nothing, sends nothing.
    -- Codes: 117001 | 117002.
    -- Sets: sample { ClubID, ClubName, ClubStatus, CanSend, RecipientName, RecipientStreet, RecipientCity, Iban, HasAccount,
    --       PlanName, PlanNo, AmountCents, DueDay, Payers (how many accounts would get a mail now) }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mysend INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, 'parents', mysend);
    SELECT 'sample' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, IF(mysend = 0, 1, 0) AS `CanSend`,
        IF(IFNULL(b.`HolderName`, '') <> '', b.`HolderName`, c.`LegalName`) AS `RecipientName`,
        c.`Address` AS `RecipientStreet`, TRIM(CONCAT(c.`PostalCode`, ' ', c.`City`)) AS `RecipientCity`,
        b.`Iban`, IF(b.`Iban` IS NULL, 0, 1) AS `HasAccount`,
        IFNULL(p.`Name`, '') AS `PlanName`, IFNULL(p.`PlanNo`, 1) AS `PlanNo`, IFNULL(p.`AmountCents`, 3500) AS `AmountCents`, IFNULL(p.`DueDay`, 15) AS `DueDay`,
        CAST((SELECT COUNT(DISTINCT g.`AdultUserID`) FROM `ClubMembers` m INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
              WHERE m.`ClubID` = c.`ClubID` AND m.`LeftDate` IS NULL) AS UNSIGNED) AS `Payers`
        FROM `Clubs` c
        LEFT JOIN `ClubBankAccounts` b ON b.`ClubID` = c.`ClubID` AND b.`IsDefault` = 1 AND b.`Active` = 1
        LEFT JOIN `FeePlans` p ON p.`FeePlanID` = (SELECT x.`FeePlanID` FROM `FeePlans` x WHERE x.`ClubID` = c.`ClubID` AND x.`Active` = 1 ORDER BY x.`PlanNo` LIMIT 1)
        WHERE c.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
