USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundCheckSave`;
DELIMITER $$
CREATE PROCEDURE `BackgroundCheckSave`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _CheckID       INT UNSIGNED,     -- 0 = a new check
    IN _SubjectUserID INT UNSIGNED,     -- whose (a new check; a change keeps the row's)
    IN _ConsentOn     DATE,             -- the person's consent to the request
    IN _RequestedOn   DATE,
    IN _IssuedOn      DATE,
    IN _Clear         TINYINT UNSIGNED, -- 1 = "clear: yes" (needed with IssuedOn)
    IN _NextCheckOn   DATE,             -- NULL = IssuedOn + the club's interval; an earlier day shortens it
    IN _Session       CHAR(36)
)
MyProc:BEGIN
    -- A POSEBNO UVJERENJE RECORDED OR CHANGED (PLAN §4.13 step 2; ZPPOKER čl. 14(2); task 21): the president, the secretary by
    -- the club's switch (BackgroundAccess) -- THE ROUTE NEEDS THE STEP-UP (§2.5). ONLY DATES AND "CLEAR: YES" (backgroundRules.ts
    -- checkDatesOk / nextCheckFor are the twins):
    --   * every day is today or before, and at most 10 years back (117896); the request only WITH the person's consent
    --     (117899) and not before it; the certificate not before the request (117896); at least one day (117896)
    --   * issued = clear (117897): a certificate that is not clear is not recorded here -- the president records a
    --     ChildWorkBan instead
    --   * the next check = issued + Clubs.BackgroundMonths (default 12: the law sets none); an earlier day shortens it, never a
    --     later one (117898)
    -- LOGGED ('background' / create | change / 'check') inside the transaction, before the answer.
    -- Codes: 117001 | 117891 | 117401 | 117003 / 117004 | 117894 no such check of this club | 117893 not a person of the
    -- club | 117896 | 117897 | 117898 | 117899 | 117919. Sets: result { BackgroundCheckID, Created }, then BackgroundPersonSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysubject, myrowclub INT UNSIGNED DEFAULT 0;
    DECLARE mymonths TINYINT UNSIGNED DEFAULT 12;
    DECLARE myauto, mynext DATE DEFAULT NULL;
    DECLARE myclear TINYINT UNSIGNED DEFAULT 0;
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname, mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BackgroundCheckSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    CALL `BackgroundAccess`(_UserID, _ClubID, mycode, myrole, mypres, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_CheckID, 0) > 0 THEN
        SELECT b.`ClubID`, b.`UserID` INTO myrowclub, mysubject FROM `BackgroundChecks` b WHERE b.`BackgroundCheckID` = _CheckID LIMIT 1;
        IF IFNULL(myrowclub, 0) <> _ClubID OR IFNULL(mysubject, 0) = 0 THEN
            SELECT 117894 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SET mysubject = IFNULL(_SubjectUserID, 0);
        CALL `ClubPeopleFill`(_ClubID);
        IF mysubject = 0 OR (NOT EXISTS (SELECT 1 FROM `tmpClubPeople` t WHERE t.`UserID` = mysubject)
                             AND NOT EXISTS (SELECT 1 FROM `BackgroundAdded` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = mysubject AND p.`EndedAt` IS NULL)) THEN
            SELECT 117893 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    -- the days
    IF (_ConsentOn IS NULL AND _RequestedOn IS NULL AND _IssuedOn IS NULL)
       OR _ConsentOn > mytoday OR _RequestedOn > mytoday OR _IssuedOn > mytoday
       OR _ConsentOn < mytoday - INTERVAL 10 YEAR OR _RequestedOn < mytoday - INTERVAL 10 YEAR OR _IssuedOn < mytoday - INTERVAL 10 YEAR THEN
        SELECT 117896 AS exit_code; LEAVE MyProc;
    END IF;
    IF _RequestedOn IS NOT NULL AND _ConsentOn IS NULL THEN
        SELECT 117899 AS exit_code; LEAVE MyProc;
    END IF;
    IF (_RequestedOn IS NOT NULL AND _RequestedOn < _ConsentOn) OR (_IssuedOn IS NOT NULL AND _RequestedOn IS NOT NULL AND _IssuedOn < _RequestedOn) THEN
        SELECT 117896 AS exit_code; LEAVE MyProc;
    END IF;
    IF _IssuedOn IS NOT NULL AND IFNULL(_Clear, 0) <> 1 THEN
        SELECT 117897 AS exit_code; LEAVE MyProc;
    END IF;
    SET mymonths = IFNULL((SELECT c.`BackgroundMonths` FROM `Clubs` c WHERE c.`ClubID` = _ClubID), 12);
    IF _IssuedOn IS NOT NULL THEN
        SET myclear = 1;
        SET myauto = DATE_ADD(_IssuedOn, INTERVAL mymonths MONTH);
        SET mynext = IFNULL(_NextCheckOn, myauto);
        IF mynext <= _IssuedOn OR mynext > myauto THEN
            SELECT 117898 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = mysubject), '');
    SET mybyname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    START TRANSACTION;
    IF IFNULL(_CheckID, 0) > 0 THEN
        UPDATE `BackgroundChecks` SET `PersonName` = myname, `ConsentOn` = _ConsentOn, `RequestedOn` = _RequestedOn, `IssuedOn` = _IssuedOn,
            `Clear` = myclear, `NextCheckOn` = mynext, `IntervalMonths` = mymonths, `ChangedAt` = NOW(), `ChangedByUserID` = _UserID, `ChangedByName` = mybyname
            WHERE `BackgroundCheckID` = _CheckID;
        SET myid = _CheckID, mycreated = 0;
    ELSE
        INSERT INTO `BackgroundChecks` (`ClubID`, `UserID`, `PersonName`, `ConsentOn`, `RequestedOn`, `IssuedOn`, `Clear`, `NextCheckOn`, `IntervalMonths`,
            `EnteredRole`, `EnteredByUserID`, `EnteredByName`)
        VALUES (_ClubID, mysubject, myname, _ConsentOn, _RequestedOn, _IssuedOn, myclear, mynext, mymonths, myrole, _UserID, mybyname);
        SET myid = LAST_INSERT_ID(), mycreated = 1;
    END IF;
    CALL `SensitiveSubjectsReset`();
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = mysubject;
    CALL `SensitiveAccessLogAdd`(_ClubID, _UserID, myrole, 'background', IF(mycreated = 1, 'create', 'change'), 'check', NULL, NULL, NULL, _Session);
    COMMIT;
    SELECT 'result' AS _set, myid AS `BackgroundCheckID`, mycreated AS `Created`, mysubject AS `UserID`;
    CALL `BackgroundPersonSets`(_ClubID, mysubject, myrole, mypres, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
