USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachProposalDecide`;
DELIMITER $$
CREATE PROCEDURE `CoachProposalDecide`(
    IN _UserID     INT UNSIGNED,
    IN _ProposalID INT UNSIGNED,
    IN _Accept     TINYINT UNSIGNED,   -- 1 = write it into the profile, 0 = refuse it
    IN _Reason     VARCHAR(200)        -- a refusal's reason (optional)
)
MyProc:BEGIN
    -- THE BOARD DECIDES A COACH'S PROPOSAL (PLAN §4.12 step 1; task 21): THE PRESIDENT OR THE SECRETARY. Accepted = the fields
    -- are written through CoachProfileApply (the one writer) in the same transaction; refused = kept with the reason. The
    -- coach gets the alert `coach_proposal_decided`. Codes: 117907 no such proposal of a club of yours (403) | 117909 | 117908
    -- already decided | 117003 / 117004 | 117905 / 117911 / 117912 | 117919.
    -- Sets: result { ProposalID, Status, ClubID, CoachUserID }, alerts, then CoachProfileSets'.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mycoachuser INT UNSIGNED DEFAULT 0;
    DECLARE mypstatus VARCHAR(10) DEFAULT '';
    DECLARE mychanges JSON DEFAULT NULL;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myclubname VARCHAR(60) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('CoachProposalDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    SELECT x.`ClubID`, x.`UserID`, x.`Status`, x.`Changes` INTO myclub, mycoachuser, mypstatus, mychanges
        FROM `CoachProposals` x WHERE x.`ProposalID` = _ProposalID LIMIT 1;
    CALL `ClubAccessGet`(IFNULL(myclub, 0), _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF IFNULL(myclub, 0) = 0 OR myrole = 0 THEN
        SELECT 117907 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117909 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'coaches', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypstatus <> 'open' THEN
        SELECT 117908 AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    SET myclubname = IFNULL((SELECT c.`ShortName` FROM `Clubs` c WHERE c.`ClubID` = myclub), '');
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    IF IFNULL(_Accept, 0) = 1 THEN
        CALL `CoachProfileApply`(myclub, mycoachuser, mychanges, _UserID, 0, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `CoachProposals` SET `Status` = IF(IFNULL(_Accept, 0) = 1, 'accepted', 'refused'), `DecidedAt` = NOW(),
        `DecidedByUserID` = _UserID, `DecidedByName` = myname, `Reason` = IF(IFNULL(_Accept, 0) = 1, '', LEFT(TRIM(IFNULL(_Reason, '')), 200))
        WHERE `ProposalID` = _ProposalID;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT u.`UserID`, _UserID, 'coach_proposal_decided', myclub, LEFT(IF(u.`LangID` = 1,
            CONCAT(myclubname, ': your proposed change to your coach profile was ', IF(IFNULL(_Accept, 0) = 1, 'accepted.', 'not accepted.')),
            CONCAT(myclubname, ': predložena izmjena vašeg profila trenera ', IF(IFNULL(_Accept, 0) = 1, 'je prihvaćena.', 'nije prihvaćena.'))), 255)
        FROM `Users` u WHERE u.`UserID` = mycoachuser AND u.`DeletedAt` IS NULL AND u.`UserID` <> _UserID;
    COMMIT;
    SELECT 'result' AS _set, _ProposalID AS `ProposalID`, IF(IFNULL(_Accept, 0) = 1, 'accepted', 'refused') AS `Status`, myclub AS `ClubID`, mycoachuser AS `CoachUserID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'coach_proposal_decided' AND n.`FromUserID` = _UserID;
    CALL `CoachProfileSets`(myclub, mycoachuser, _UserID, 1, 1);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
