USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubRequestApprove`;
DELIMITER $$
CREATE PROCEDURE `AdminClubRequestApprove`(
    IN _AdminUserID INT UNSIGNED,
    IN _RequestID   INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN APPROVES A CLUB REQUEST (PLAN §3.1 step 3; audited by the API,
    -- 'club-request.approve'), after checking by hand that the asker belongs to the club.
    -- IT NEEDS THE DATA PROCESSING AGREEMENT: a contract record of the club, kind 'dpa', status
    -- 'signed', WITH ITS PDF (117024 otherwise). Then, in one transaction: the club becomes
    -- 'setup' (it works for its board and sends nothing to parents), the asker gets the role
    -- they claimed (ClubRoleAdd, the one place a role is given), the request is closed, and the
    -- asker gets an alert. WHEN THE ASKER IS NOT THE PRESIDENT, the API invites the president
    -- by e-mail right after (ClubRoleInvite from the console; result.PresidentEmail).
    -- THE SPORTS THE REQUEST ASKED FOR BECOME THE CLUB'S SECTIONS (task 69, PLAN §3.1 step 1, §4.17), in the same
    -- transaction: a sport of the list under its Croatian name, Ostalo under the name typed, each with the sport's default
    -- medical interval (Sports.MedicalMonths); the board may change the interval later (ClubSectionSave).
    -- Codes: 115203 | 117023 no such open request | 117024 no signed DPA with a PDF |
    --        117010 rolled back.
    -- Sets: result { RequestID, ClubID, ClubName, Status, UserID, Role, AskerEmail, AskerName,
    --       LangID, PresidentEmail, PresidentName }, alerts (0..1), sections { SectionID, SportID, Sport, MedicalMonths }.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myclub INT UNSIGNED DEFAULT NULL;
    DECLARE myuser INT UNSIGNED DEFAULT NULL;
    DECLARE myrole VARCHAR(15) DEFAULT NULL;
    DECLARE myroleid INT UNSIGNED DEFAULT 0;
    DECLARE mynew TINYINT UNSIGNED DEFAULT 0;
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminClubRequestApprove: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT q.`ClubID`, q.`UserID`, q.`RoleClaimed` INTO myclub, myuser, myrole
        FROM `ClubRequests` q INNER JOIN `Clubs` c ON c.`ClubID` = q.`ClubID` AND c.`Status` = 'requested'
        WHERE q.`RequestID` = _RequestID AND q.`Status` = 'open' LIMIT 1;
    -- The asker must still be an active account: the role is theirs.
    IF myclub IS NULL OR myuser IS NULL
       OR NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = myuser AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL) THEN
        SELECT 117023 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `ClubContracts` k WHERE k.`ClubID` = myclub AND k.`Kind` = 'dpa' AND k.`Status` = 'signed'
                   AND k.`SignedOn` IS NOT NULL AND k.`FileS3Key` IS NOT NULL) THEN
        SELECT 117024 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `Clubs` SET `Status` = 'setup', `StatusAt` = NOW() WHERE `ClubID` = myclub;
    CALL `ClubRoleAdd`(myclub, myuser, myrole, '', _AdminUserID, myroleid, mynew);
    INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`, `Active`)
        SELECT myclub, rs.`SportID`, IF(sp.`Kind` = 'other', rs.`Name`, sp.`NameHr`), sp.`MedicalMonths`, 1
        FROM `ClubRequestSports` rs INNER JOIN `Sports` sp ON sp.`SportID` = rs.`SportID`
        WHERE rs.`RequestID` = _RequestID
          AND NOT EXISTS (SELECT 1 FROM `Sections` x WHERE x.`ClubID` = myclub
                          AND x.`Sport` = IF(sp.`Kind` = 'other', rs.`Name`, sp.`NameHr`))
        ORDER BY rs.`RequestSportID`;
    UPDATE `ClubRequests` SET `Status` = 'approved', `DecidedByUserID` = _AdminUserID, `DecidedAt` = NOW(), `RefuseReason` = ''
        WHERE `RequestID` = _RequestID;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT myuser, _AdminUserID, 'club_request_approved', myclub, LEFT(c.`ShortName`, 255)
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SET mynotif = LAST_INSERT_ID();
    COMMIT;
    SELECT 'result' AS _set, _RequestID AS `RequestID`, c.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status`,
        myuser AS `UserID`, myrole AS `Role`, u.`Email` AS `AskerEmail`,
        TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `AskerName`, u.`LangID`,
        q.`PresidentEmail`, q.`PresidentName`
        FROM `Clubs` c
        INNER JOIN `ClubRequests` q ON q.`RequestID` = _RequestID
        INNER JOIN `Users` u ON u.`UserID` = myuser
        WHERE c.`ClubID` = myclub;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 'sections' AS _set, s.`SectionID`, s.`SportID`, s.`Sport`, s.`MedicalMonths`
        FROM `Sections` s WHERE s.`ClubID` = myclub ORDER BY s.`SectionID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
