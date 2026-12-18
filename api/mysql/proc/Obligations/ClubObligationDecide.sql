USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubObligationDecide`;
DELIMITER $$
CREATE PROCEDURE `ClubObligationDecide`(
    IN _UserID       INT UNSIGNED,
    IN _ObligationID INT UNSIGNED,
    IN _Status       VARCHAR(10),    -- done | dismissed | open (take a decision back)
    IN _Reason       VARCHAR(12),    -- '' | on_paper | left_club | not_needed | other
    IN _Note         VARCHAR(300),
    IN _Session      CHAR(36)        -- the token's jti (the sensitive-data log's app)
)
MyProc:BEGIN
    -- AN OBLIGATION MARKED DONE OR DISMISSED (PLAN §4.16 "each can be marked done or dismissed with a note"; task 25), or such a
    -- decision taken back. Who: a board role that SEES the kind (ObligationKindsVisibleFill); everybody else "not found" (117992,
    -- a 403). An open row is decided; a done / dismissed one may be opened again; a RESOLVED one is the data's (117994).
    -- A SENSITIVE kind (a medical certificate, a criminal-record check, a ban's step): A REASON FROM THE LIST AND NO NOTE (117993)
    -- -- PLAN §4.0: dates and a flag, never a diagnosis or an offence -- and the change is LOGGED (SensitiveAccessLogAdd, 'change',
    -- 'obligations') with its member / person. Any other kind: the note is free (<= 300); a dismissal needs a reason or a note
    -- (117995). A data row the board marked stays so while the same condition holds (the fill keeps its Status); a new occurrence
    -- (another certificate run out, another statement) is a new row. Audited by the API (obligation.decide).
    -- Codes: 117992 | 117003 closed | 117004 paused | 117993 | 117994 | 117995 | 117996 (SQL).
    -- Sets: obligation { ObligationID, Kind, Status, Reason, Note, DecidedByName, DecidedAt }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(30) DEFAULT '';
    DECLARE mystatusnow VARCHAR(10) DEFAULT '';
    DECLARE mymember, myperson INT UNSIGNED DEFAULT NULL;
    DECLARE mysens VARCHAR(12) DEFAULT '';
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclubstatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myreason VARCHAR(12) DEFAULT IFNULL(_Reason, '');
    DECLARE mynote VARCHAR(300) DEFAULT TRIM(IFNULL(_Note, ''));
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubObligationDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117996 AS exit_code;
    END;
    SELECT o.`ClubID`, o.`Kind`, o.`Status`, o.`MemberID`, o.`PersonID`, k.`Sensitive`
        INTO myclub, mykind, mystatusnow, mymember, myperson, mysens
        FROM `Obligations` o INNER JOIN `ObligationKinds` k ON k.`Code` = o.`Kind`
        WHERE o.`ObligationID` = _ObligationID;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117992 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, myclubstatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    CALL `ObligationKindsVisibleFill`(mypres, mytreas, mysec);
    IF myfound = 0 OR myrole = 0 OR NOT EXISTS (SELECT 1 FROM `tmpObKinds` t WHERE t.`Code` = mykind) THEN
        SELECT 117992 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Status, '') NOT IN ('done', 'dismissed', 'open') OR myreason NOT IN ('', 'on_paper', 'left_club', 'not_needed', 'other')
       OR (_Status = 'open' AND mystatusnow NOT IN ('done', 'dismissed'))
       OR (_Status IN ('done', 'dismissed') AND mystatusnow <> 'open') THEN
        SELECT 117994 AS exit_code; LEAVE MyProc;
    END IF;
    IF mysens <> '' AND _Status <> 'open' AND (mynote <> '' OR myreason = '') THEN
        SELECT 117993 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Status = 'dismissed' AND myreason = '' AND mynote = '' THEN
        SELECT 117995 AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    IF _Status = 'open' THEN
        UPDATE `Obligations` SET `Status` = 'open', `Reason` = '', `Note` = '', `DecidedByUserID` = NULL, `DecidedByName` = '', `DecidedAt` = NULL
            WHERE `ObligationID` = _ObligationID;
    ELSE
        UPDATE `Obligations` SET `Status` = _Status, `Reason` = myreason, `Note` = IF(mysens <> '', '', mynote),
               `DecidedByUserID` = _UserID, `DecidedByName` = myname, `DecidedAt` = NOW()
            WHERE `ObligationID` = _ObligationID;
    END IF;
    -- a decision on a line that names health or criminal-record data is a logged change
    IF mysens = 'medical' AND mymember IS NOT NULL THEN
        CALL `SensitiveSubjectsReset`();
        INSERT IGNORE INTO `tmpSensSubjects` (`MemberID`) VALUES (mymember);
        CALL `SensitiveAccessLogAdd`(myclub, _UserID, IF(mypres = 1, 'president', 'secretary'), 'medical', 'change', 'obligations', NULL, NULL, NULL, _Session);
    ELSEIF mysens = 'background' AND myperson IS NOT NULL THEN
        CALL `SensitiveSubjectsReset`();
        INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) VALUES (myperson);
        CALL `SensitiveAccessLogAdd`(myclub, _UserID, 'president', 'background', 'change', 'obligations', NULL, NULL, NULL, _Session);
    END IF;
    COMMIT;
    SELECT 'obligation' AS _set, o.`ObligationID`, o.`ClubID`, o.`Kind`, o.`Status`, o.`Reason`, o.`Note`, o.`DecidedByName`,
        DATE_FORMAT(o.`DecidedAt`, '%Y-%m-%d %H:%i') AS `DecidedAt`
        FROM `Obligations` o WHERE o.`ObligationID` = _ObligationID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
