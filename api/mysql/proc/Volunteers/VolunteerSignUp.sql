USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerSignUp`;
DELIMITER $$
CREATE PROCEDURE `VolunteerSignUp`(
    IN _UserID        INT UNSIGNED,
    IN _ActionID      INT UNSIGNED,
    IN _MemberID      INT UNSIGNED,      -- my own record or a child's (a full guardian); 0 = myself as an account the club knows
    IN _BirthDate     DATE,              -- asked only when the club does not know it (NULL = not asked)
    IN _Sex           VARCHAR(1),        -- m | f | '' | NULL (not asked)
    IN _Foreign       TINYINT,           -- 1 = not a Croatian citizen | 0 | NULL (not asked)
    IN _WantsContract TINYINT            -- 1 = the volunteer asks for a written contract (Zakon o volonterstvu čl. 26(3))
)
MyProc:BEGIN
    -- "PRIJAVLJUJEM SE" (PLAN §4.28 step 2; task 83): a member, a parent for a child (a FULL guardian; a helper never: 118305), or an
    -- account the club knows (a role, a guardian) for themself signs up for an OPEN action of the club (118304). The club's one row
    -- for the person is found or made (VolunteerEnsure); THE AGE RULE is checked at once (VolunteerAgeCheck: 15-17 only with the
    -- legal representative's written consent, under 15 only an educational action inside 06-23, never abroad unaccompanied, nobody
    -- under 18 on a higher-risk one: čl. 12, 13), and an action with children needs an account to keep the criminal-record check on
    -- (118308; the check itself is asked at acceptance). A withdrawn sign-up may sign up again. The leader and the secretaries (else
    -- the presidents) get `volunteer_signup` (ClubSendCheck 'staff').
    -- POST /volunteering/actions/:id/sign-up.
    -- Codes: 118302 (a 403) | 118305 (a 403) | 117401 | 117003 | 117004 | 118304 | 118339 the birth date or the sex | 118319 already |
    -- 118320 declined or taken off before | 118308 | the age codes 118310-118315 | 117010. Sets: signup { SignupID, VolunteerID, Status }, alerts.
    DECLARE mycode, mysendcode, myage INT DEFAULT 0;
    DECLARE myclub, mymclub, mymember, myvol, mysignup, mylock, myleader INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mystatus, myastatus VARCHAR(10) DEFAULT '';
    DECLARE myends DATE DEFAULT NULL;
    DECLARE mykids TINYINT UNSIGNED DEFAULT 0;
    DECLARE myok, myacct TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myvname, mybyname VARCHAR(101) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VolunteerSignUp: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT a.`ClubID`, a.`Status`, a.`EndsOn`, a.`WithChildren`, a.`Title`, IFNULL(a.`LeaderUserID`, 0)
        INTO myclub, myastatus, myends, mykids, mytitle, myleader
        FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118302 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_MemberID, 0) > 0 THEN
        CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, mymclub);
        IF IFNULL(mylevel, '') = 'helper' THEN
            SELECT 118305 AS exit_code; LEAVE MyProc;
        END IF;
        IF IFNULL(mylevel, '') NOT IN ('own', 'full') OR mymclub <> myclub THEN
            SELECT 118302 AS exit_code; LEAVE MyProc;
        END IF;
        SET mymember = _MemberID;
    ELSE
        -- myself: my own record in the club when there is one, else an account the club knows
        SELECT m.`MemberID` INTO mymember FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` AND p.`UserID` = _UserID
            WHERE m.`ClubID` = myclub AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday) LIMIT 1;
        SET mymember = IFNULL(mymember, 0);
        IF mymember = 0 THEN
            CALL `ClubPeopleFill`(myclub);
            IF NOT EXISTS (SELECT 1 FROM `tmpClubPeople` t WHERE t.`UserID` = _UserID) THEN
                DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
                SELECT 118302 AS exit_code; LEAVE MyProc;
            END IF;
            DROP TEMPORARY TABLE IF EXISTS `tmpClubPeople`;
        END IF;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'volunteers', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myastatus <> 'open' OR myends < mytoday THEN
        SELECT 118304 AS exit_code; LEAVE MyProc;
    END IF;
    IF (_BirthDate IS NOT NULL AND (_BirthDate > mytoday OR _BirthDate < '1900-01-01')) OR (_Sex IS NOT NULL AND _Sex NOT IN ('', 'm', 'f')) THEN
        SELECT 118339 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'staff', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    SELECT a.`ActionID` INTO mylock FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID FOR UPDATE;
    CALL `VolunteerEnsure`(myclub, NULLIF(mymember, 0), IF(mymember = 0, _UserID, NULL), _BirthDate, _Sex, _Foreign, _UserID, mybyname, myvol);
    IF IFNULL(myvol, 0) = 0 THEN
        ROLLBACK;
        SELECT 117010 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT s.`SignupID`, s.`Status` INTO mysignup, mystatus FROM `VolunteerSignups` s WHERE s.`ActionID` = _ActionID AND s.`VolunteerID` = myvol LIMIT 1;
    IF mystatus IN ('signed', 'accepted') THEN
        ROLLBACK;
        SELECT 118319 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus IN ('declined', 'removed') THEN
        ROLLBACK;
        SELECT 118320 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerAgeCheck`(myvol, _ActionID, mycode, myage);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mykids = 1 THEN
        CALL `VolunteerChildWorkOk`(myclub, myvol, mytoday, myok, myacct);
        IF myacct = 0 THEN
            ROLLBACK;
            SELECT 118308 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF IFNULL(mysignup, 0) = 0 THEN
        INSERT INTO `VolunteerSignups` (`ClubID`, `ActionID`, `VolunteerID`, `Status`, `WantsContract`, `SignedByUserID`, `SignedByName`, `SignedAt`)
            VALUES (myclub, _ActionID, myvol, 'signed', IF(IFNULL(_WantsContract, 0) = 1, 1, 0), _UserID, IFNULL(mybyname, ''), UTC_TIMESTAMP());
        SET mysignup = LAST_INSERT_ID();
    ELSE
        UPDATE `VolunteerSignups` s SET s.`Status` = 'signed', s.`WantsContract` = IF(IFNULL(_WantsContract, 0) = 1, 1, 0), s.`SignedByUserID` = _UserID,
                s.`SignedByName` = IFNULL(mybyname, ''), s.`SignedAt` = UTC_TIMESTAMP(), s.`DecidedByUserID` = NULL, s.`DecidedByName` = '', s.`DecidedAt` = NULL,
                s.`DecideNote` = ''
            WHERE s.`SignupID` = mysignup;
    END IF;
    IF mysendcode = 0 THEN
        SELECT LEFT(TRIM(CONCAT(v.`Name`, ' ', v.`Surname`)), 101) INTO myvname FROM `Volunteers` v WHERE v.`VolunteerID` = myvol LIMIT 1;
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT u.`UserID`, _UserID, 'volunteer_signup', _ActionID,
                   LEFT(CONCAT(IF(u.`LangID` = 1, 'New volunteer', 'Nova prijava za volontiranje'), ' · ', mytitle, ': ', IFNULL(myvname, '')), 255)
            FROM `Users` u
            WHERE u.`DeletedAt` IS NULL AND u.`Activity` = 1 AND u.`UserID` <> _UserID
              AND (u.`UserID` = myleader
                   OR u.`UserID` IN (SELECT r.`UserID` FROM `ClubRoles` r WHERE r.`ClubID` = myclub AND r.`Active` = 1
                                       AND (r.`Role` = 'secretary' OR (r.`Role` = 'president'
                                            AND NOT EXISTS (SELECT 1 FROM `ClubRoles` r2 WHERE r2.`ClubID` = myclub AND r2.`Active` = 1 AND r2.`Role` = 'secretary')))));
    END IF;
    COMMIT;
    SELECT 'signup' AS _set, mysignup AS `SignupID`, myvol AS `VolunteerID`, 'signed' AS `Status`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_signup' AND n.`RefID` = _ActionID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
