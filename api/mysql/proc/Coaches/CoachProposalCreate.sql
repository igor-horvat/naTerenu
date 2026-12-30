USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachProposalCreate`;
DELIMITER $$
CREATE PROCEDURE `CoachProposalCreate`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _Changes JSON               -- the profile's keys the coach proposes (CoachProfileDto)
)
MyProc:BEGIN
    -- A COACH PROPOSES A CHANGE TO THEIR OWN PROFILE (PLAN §4.12 step 1 "the coach can propose changes"; task 21): only the
    -- person themself, with an active coach or team-manager role in the club. The values are checked as a save would check
    -- them (CoachProfileApply, dry run); one OPEN proposal per coach -- a new one withdraws the old. The president and the
    -- secretaries get the alert `coach_proposal`. Nothing is written to the profile until one of them accepts.
    -- Codes: 117001 | 117906 only a coach of the club proposes for themself | 117003 / 117004 | 117905 / 117911 / 117912 |
    -- 117919. Sets: proposal { ProposalID, ClubID, Status }, alerts.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myclubname VARCHAR(60) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('CoachProposalCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycoach = 0 AND mymgr = 0 THEN
        SELECT 117906 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'coaches', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `CoachProfileApply`(_ClubID, _UserID, _Changes, _UserID, 1, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    SET myclubname = IFNULL((SELECT c.`ShortName` FROM `Clubs` c WHERE c.`ClubID` = _ClubID), '');
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    UPDATE `CoachProposals` SET `Status` = 'withdrawn', `DecidedAt` = NOW()
        WHERE `ClubID` = _ClubID AND `UserID` = _UserID AND `Status` = 'open';
    INSERT INTO `CoachProposals` (`ClubID`, `UserID`, `Changes`) VALUES (_ClubID, _UserID, _Changes);
    SET myid = LAST_INSERT_ID();
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT r.`UserID`, _UserID, 'coach_proposal', _ClubID, LEFT(IF(u.`LangID` = 1,
            CONCAT('Coach ', myname, ' proposes a change to their profile (', myclubname, ').'),
            CONCAT('Trener ', myname, ' predlaže izmjenu svog profila (', myclubname, ').')), 255)
        FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('president', 'secretary') AND r.`UserID` <> _UserID;
    COMMIT;
    SELECT 'proposal' AS _set, myid AS `ProposalID`, _ClubID AS `ClubID`, 'open' AS `Status`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'coach_proposal' AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
