USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubInstalmentRequestsList`;
DELIMITER $$
CREATE PROCEDURE `ClubInstalmentRequestsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Status VARCHAR(10)           -- '' = all | open | approved | refused | withdrawn
)
MyProc:BEGIN
    -- THE REQUESTS TO PAY IN INSTALMENTS (task 77): the treasurer and the president, newest first (500). GET /clubs/:id/fees/instalment-requests.
    -- Codes: 117001 | 117002. Sets: requests { RequestID, MemberID, MemberNo, Name, Surname, ChargeID, PlanName, Period, AmountCents,
    --        PaidCents, DueDate, ChargeStatus, Parts, Note, Status, AskedByName, DecidedByName, DecidedAt, DecisionNote, CreatedAt }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'requests' AS _set, r.`RequestID`, r.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, r.`ChargeID`, ch.`PlanName`, ch.`Kind`, ch.`Period`,
        ch.`AmountCents`, ch.`PaidCents`, ch.`DueDate`, ch.`Status` AS `ChargeStatus`, r.`Parts`, r.`Note`, r.`Status`, r.`AskedByName`, r.`DecidedByName`,
        r.`DecidedAt`, r.`DecisionNote`, r.`CreatedAt`
        FROM `InstalmentRequests` r
        INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        INNER JOIN `Charges` ch ON ch.`ChargeID` = r.`ChargeID`
        WHERE r.`ClubID` = _ClubID AND (IFNULL(_Status, '') = '' OR r.`Status` = _Status)
        ORDER BY (r.`Status` = 'open') DESC, r.`RequestID` DESC
        LIMIT 500;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
