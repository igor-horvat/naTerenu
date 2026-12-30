USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeInstalmentsSet`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeInstalmentsSet`(
    IN _UserID    INT UNSIGNED,
    IN _ChargeID  INT UNSIGNED,
    IN _Parts     JSON,                 -- [{ "DueDate": "YYYY-MM-DD", "AmountCents": n }, ...] in order: 2-12 parts
    IN _RequestID INT UNSIGNED          -- the payer's request this answers (0 = none)
)
MyProc:BEGIN
    -- SPLIT A CHARGE INTO INSTALMENTS (obročna otplata; PLAN §4.22 step 3; task 77): THE TREASURER OR THE PRESIDENT splits an
    -- open (or partly paid) plan charge or opening debt into 2-12 parts with their days. THE PARTS ADD UP TO THE CHARGE'S AMOUNT
    -- TO THE CENT; the days go strictly up, none before today, none more than two years on (familyFeesRules.ts partsRefusal is the
    -- twin). Each part is a charge of its own (Kind fee, the plan, the income type and the period of the parent, PlanNo
    -- 9001-9999 by CourtPlanNoNext, "Rata k/N: <name>", its own reference and slips); the parent is cancelled with the reason
    -- "Podijeljeno na N rata" and Instalments = N (so the run does not charge it again: FeeRunCandidates). What was paid of the
    -- parent is released to the credit and the credit rule puts it on the oldest open charges -- the first parts, as a rule.
    -- REMINDERS AND DEBTS FOLLOW THE PARTS by themselves (they read live charges and their due days). With _RequestID the payer's
    -- request is approved and the asker gets `instalment_decided`. Audited by the controller (fees.charge-instalments).
    -- POST /fees/charges/:id/instalments.
    -- Codes: 117609 no such charge of a club of yours | 117002 | 117003 | 117004 | 117614 the member left | 118167 this charge
    --        cannot be split | 118168 the parts | 118170 no such request of that charge | 118171 the request is not open
    --        | 117619 a reference does not fit | 117010.
    -- Sets: charge { ChargeID, ClubID, MemberID, Status, Instalments }, parts { ChargeID, InstalmentNo, DueDate, AmountCents,
    --       PaidCents, Status, Reference }, slips { Slips, SlipsHeld }, alerts, watchers.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, myfeeplan, mymemberno, mypart, myasker, mylastnotif, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(16) DEFAULT '';
    DECLARE mychstatus VARCHAR(12) DEFAULT '';
    DECLARE myamount, mypaid, mysum, myamt BIGINT DEFAULT 0;
    DECLARE myplanname VARCHAR(80) DEFAULT '';
    DECLARE myincome VARCHAR(12) DEFAULT '';
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE myinst, myinstno, myn, myk, mynull TINYINT UNSIGNED DEFAULT 0;
    DECLARE myplanno SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myref VARCHAR(22) DEFAULT NULL;
    DECLARE myday, myprev DATE DEFAULT NULL;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE myreqstatus VARCHAR(10) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myreleased, myapplied, mymade, myslips INT UNSIGNED DEFAULT 0;
    DECLARE mywhy, myheld VARCHAR(12) DEFAULT '';
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChargeInstalmentsSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT ch.`ClubID`, ch.`MemberID`, ch.`Kind`, ch.`Status`, ch.`AmountCents`, ch.`PaidCents`, IFNULL(ch.`FeePlanID`, 0), ch.`PlanName`, ch.`IncomeType`,
           ch.`Period`, ch.`Instalments`, ch.`InstalmentNo`
        INTO myclub, mymember, mykind, mychstatus, myamount, mypaid, myfeeplan, myplanname, myincome, myperiod, myinst, myinstno
        FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117609 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117609 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`MemberNo`, m.`LeftDate` INTO mymemberno, myleft FROM `ClubMembers` m WHERE m.`MemberID` = mymember LIMIT 1;
    IF myleft IS NOT NULL THEN
        SELECT 117614 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT ((mykind = 'fee' AND myfeeplan > 0) OR mykind = 'opening') OR mychstatus NOT IN ('open', 'partly') OR myinst > 0 OR myinstno > 0 THEN
        SELECT 118167 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Parts IS NULL OR JSON_TYPE(_Parts) <> 'ARRAY' THEN
        SELECT 118168 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpInstParts`;
    CREATE TEMPORARY TABLE `tmpInstParts` (`No` INT UNSIGNED NOT NULL PRIMARY KEY, `DueDate` DATE NULL, `AmountCents` BIGINT NULL, `ChargeID` INT UNSIGNED NULL) ENGINE=MEMORY;
    INSERT INTO `tmpInstParts` (`No`, `DueDate`, `AmountCents`)
        SELECT j.`n`, j.`d`, j.`a` FROM JSON_TABLE(_Parts, '$[*]' COLUMNS (
            `n` FOR ORDINALITY,
            `d` DATE   PATH '$.DueDate' NULL ON EMPTY NULL ON ERROR,
            `a` BIGINT PATH '$.AmountCents' NULL ON EMPTY NULL ON ERROR)) j;
    SELECT COUNT(*), IFNULL(SUM(p.`AmountCents`), 0), IFNULL(SUM(IF(p.`DueDate` IS NULL OR p.`AmountCents` IS NULL OR p.`AmountCents` <= 0, 1, 0)), 0)
        INTO myn, mysum, mynull FROM `tmpInstParts` p;
    IF myn < 2 OR myn > 12 OR mynull > 0 OR mysum <> myamount THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpInstParts`;
        SELECT 118168 AS exit_code; LEAVE MyProc;
    END IF;
    SET myk = 1, myprev = NULL;
    WHILE myk <= myn DO
        SET myday = (SELECT p.`DueDate` FROM `tmpInstParts` p WHERE p.`No` = myk);
        IF myday < CURDATE() OR myday > CURDATE() + INTERVAL 2 YEAR OR (myprev IS NOT NULL AND myday <= myprev) THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpInstParts`;
            SELECT 118168 AS exit_code; LEAVE MyProc;
        END IF;
        SET myprev = myday, myk = myk + 1;
    END WHILE;
    IF IFNULL(_RequestID, 0) > 0 THEN
        SELECT r.`Status`, IFNULL(r.`AskedByUserID`, 0) INTO myreqstatus, myasker FROM `InstalmentRequests` r
            WHERE r.`RequestID` = _RequestID AND r.`ChargeID` = _ChargeID LIMIT 1;
        IF IFNULL(myreqstatus, '') = '' THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpInstParts`;
            SELECT 118170 AS exit_code; LEAVE MyProc;
        END IF;
        IF myreqstatus <> 'open' THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpInstParts`;
            SELECT 118171 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = mymember FOR UPDATE;
    CALL `ChargeReleaseToCredit`(_ChargeID, myreleased);
    UPDATE `Charges` SET `Status` = 'cancelled', `Reason` = CONCAT('Podijeljeno na ', myn, ' rata'), `Instalments` = myn,
           `StatusByUserID` = _UserID, `StatusByName` = IFNULL(mybyname, ''), `StatusAt` = NOW()
        WHERE `ChargeID` = _ChargeID;
    UPDATE `Slips` SET `MailState` = 'dropped' WHERE `ChargeID` = _ChargeID AND `MailState` = 'queued';
    SET myk = 1;
    WHILE myk <= myn DO
        SELECT p.`DueDate`, p.`AmountCents` INTO myday, myamt FROM `tmpInstParts` p WHERE p.`No` = myk;
        CALL `CourtPlanNoNext`(mymember, myperiod, 0, myplanno);
        SET myref = NULL;
        IF myplanno > 0 THEN
            CALL `FeeReference`(mymemberno, myperiod, myplanno, myref);
        END IF;
        IF myref IS NULL THEN
            ROLLBACK;
            DROP TEMPORARY TABLE IF EXISTS `tmpInstParts`;
            SELECT 117619 AS exit_code; LEAVE MyProc;
        END IF;
        INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `PlanNo`, `PlanName`, `IncomeType`, `RunID`, `InstalmentOfChargeID`, `InstalmentNo`,
                `Instalments`, `Period`, `BaseCents`, `DiscountCents`, `AmountCents`, `PaidCents`, `DueDate`, `EntryDate`, `Model`, `Reference`, `Status`,
                `IssuedByUserID`, `IssuedByName`)
            VALUES (myclub, mymember, 'fee', NULLIF(myfeeplan, 0), myplanno,
                LEFT(CONCAT('Rata ', myk, '/', myn, ': ', IF(mykind = 'opening' OR myplanname = '', 'Početno stanje', myplanname)), 80),
                myincome, NULL, _ChargeID, myk, myn, myperiod, myamt, 0, myamt, 0, myday, CURDATE(), 'HR01', myref, 'open', _UserID, IFNULL(mybyname, ''));
        UPDATE `tmpInstParts` SET `ChargeID` = LAST_INSERT_ID() WHERE `No` = myk;
        SET myk = myk + 1;
    END WHILE;
    -- what was paid of the parent pays the parts (the credit rule: the oldest open first); a part paid in full gets no slip
    CALL `MemberCreditApply`(mymember, _UserID, mybyname, myapplied);
    SET myk = 1;
    WHILE myk <= myn DO
        SET mypart = (SELECT p.`ChargeID` FROM `tmpInstParts` p WHERE p.`No` = myk);
        CALL `SlipsMakeForCharge`(mypart, 0, mymade, mywhy);
        SET myslips = myslips + IFNULL(mymade, 0);
        IF IFNULL(mywhy, '') <> '' THEN
            SET myheld = mywhy;
        END IF;
        SET myk = myk + 1;
    END WHILE;
    IF IFNULL(_RequestID, 0) > 0 THEN
        UPDATE `InstalmentRequests` SET `Status` = 'approved', `DecidedByUserID` = _UserID, `DecidedByName` = IFNULL(mybyname, ''), `DecidedAt` = NOW()
            WHERE `RequestID` = _RequestID;
        SET myhr = LEFT(CONCAT('Odobreno plaćanje na rate: ', IF(mykind = 'opening' OR myplanname = '', 'Početno stanje', myplanname), ' u ', myn, ' rata.'), 255);
        SET myen = LEFT(CONCAT('Instalments approved: ', IF(mykind = 'opening' OR myplanname = '', 'Opening balance', myplanname), ' in ', myn, ' parts.'), 255);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT u.`UserID`, _UserID, 'instalment_decided', mymember, IF(u.`LangID` = 5, myhr, myen)
            FROM `Users` u WHERE u.`UserID` = myasker AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    END IF;
    COMMIT;
    SELECT 'charge' AS _set, ch.`ChargeID`, ch.`ClubID`, ch.`MemberID`, ch.`Status`, ch.`Instalments`, myreleased AS `ReleasedCents`
        FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID;
    SELECT 'parts' AS _set, ch.`ChargeID`, ch.`InstalmentNo`, ch.`DueDate`, ch.`AmountCents`, ch.`PaidCents`, ch.`Status`, ch.`Reference`
        FROM `Charges` ch WHERE ch.`InstalmentOfChargeID` = _ChargeID ORDER BY ch.`InstalmentNo`;
    SELECT 'slips' AS _set, myslips AS `Slips`, myheld AS `SlipsHeld`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'instalment_decided' AND n.`RefID` = mymember AND n.`FromUserID` <=> _UserID;
    DROP TEMPORARY TABLE IF EXISTS `tmpInstParts`;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    CREATE TEMPORARY TABLE `tmpFeeWatchers` (`UserID` INT UNSIGNED NOT NULL, `MemberID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `MemberID`)) ENGINE=MEMORY;
    CALL `MemberFeeWatchersFill`(mymember);
    SELECT 'watchers' AS _set, w.`UserID`, w.`MemberID` FROM `tmpFeeWatchers` w;
    DROP TEMPORARY TABLE IF EXISTS `tmpFeeWatchers`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
