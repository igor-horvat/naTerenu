USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberRequestsList`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberRequestsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Status VARCHAR(10)          -- 'open' (default) | 'all'
)
MyProc:BEGIN
    -- THE GUARDIANS' REQUESTS, for the secretary (the console's "Članovi -> Zahtjevi"; task 10): the
    -- president or the secretary. A correction comes with the record's value now (OldValue; for
    -- the Oib both are ciphertext, which the API opens for these two roles only).
    -- Codes: 117001 | 117002.
    -- Sets: requests (the newest 300), summary { Open }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'requests' AS _set, r.`RequestID`, r.`MemberID`, m.`MemberNo`, m.`Name` AS `MemberName`, m.`Surname` AS `MemberSurname`,
        r.`Kind`, r.`Field`,
        CASE r.`Field` WHEN 'Name' THEN m.`Name` WHEN 'Surname' THEN m.`Surname` WHEN 'Oib' THEN m.`OibEnc`
                       WHEN 'BirthDate' THEN DATE_FORMAT(m.`BirthDate`, '%Y-%m-%d') ELSE NULL END AS `OldValue`,
        r.`NewValue`, r.`Note`, r.`Status`, r.`ByName`, r.`CreatedAt`, r.`DecidedByName`, r.`DecideReason`, r.`DecidedAt`
        FROM `MemberRequests` r INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        WHERE r.`ClubID` = _ClubID AND (IFNULL(_Status, '') = 'all' OR r.`Status` = 'open')
        ORDER BY (r.`Status` = 'open') DESC, r.`RequestID` DESC LIMIT 300;
    SELECT 'summary' AS _set, COUNT(*) AS `Open` FROM `MemberRequests` r WHERE r.`ClubID` = _ClubID AND r.`Status` = 'open';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
