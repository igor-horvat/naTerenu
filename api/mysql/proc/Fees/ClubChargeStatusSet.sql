USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeStatusSet`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeStatusSet`(
    IN _UserID   INT UNSIGNED,
    IN _ChargeID INT UNSIGNED,
    IN _Action   VARCHAR(10),        -- cancel | write_off
    IN _Reason   VARCHAR(300)
)
MyProc:BEGIN
    -- CANCEL OR WRITE OFF A CHARGE (PLAN §4.3 step 4, §5.12; task 12): THE TREASURER OR THE
    -- PRESIDENT, ALWAYS WITH A REASON, and audited by the controller (fees.charge-cancel,
    -- fees.charge-write-off; a refusal too). The row stays, with who, when and why.
    --   cancel     the charge was wrong: it is owed no more, its reference is free again, so the
    --              right one can be issued (ClubChargeIssueOne). Only while nothing was paid on it
    --              (117621: undo the payment's match first -- task 14).
    --   write_off  the club gives up the unpaid rest of an open or partly paid charge; what was
    --              paid stays paid. The charge stays live: it is not issued again.
    -- Codes: 117609 no such charge of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117612 no reason (at least 3 characters) | 117613 not in a state for that
    --        | 117621 cancelling a charge with a payment.
    -- Sets: charge { ChargeID, ClubID, MemberID, Kind, PlanNo, Period, AmountCents, PaidCents, Status }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, myamount, mypaid, myplanno INT UNSIGNED DEFAULT 0;
    DECLARE mychargestatus, mynew VARCHAR(12) DEFAULT '';
    DECLARE mykind VARCHAR(16) DEFAULT '';
    DECLARE myperiod CHAR(6) DEFAULT '';
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChargeStatusSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT ch.`ClubID`, ch.`MemberID`, ch.`AmountCents`, ch.`PaidCents`, ch.`PlanNo`, ch.`Status`, ch.`Kind`, ch.`Period`
        INTO myclub, mymember, myamount, mypaid, myplanno, mychargestatus, mykind, myperiod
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
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 117612 AS exit_code; LEAVE MyProc;
    END IF;
    IF mykind IN ('refund', 'transfer_out', 'transfer_in') THEN
        SELECT 117613 AS exit_code; LEAVE MyProc;   -- task 77: a refund is cancelled as a refund; a transfer stands
    END IF;
    IF IFNULL(_Action, '') = 'cancel' THEN
        IF mychargestatus NOT IN ('open', 'partly', 'paid') THEN
            SELECT 117613 AS exit_code; LEAVE MyProc;
        END IF;
        IF mypaid > 0 OR mychargestatus <> 'open' THEN
            SELECT 117621 AS exit_code; LEAVE MyProc;
        END IF;
        SET mynew = 'cancelled';
    ELSEIF IFNULL(_Action, '') = 'write_off' THEN
        IF mychargestatus NOT IN ('open', 'partly') OR mykind = 'opening_credit' THEN
            SELECT 117613 AS exit_code; LEAVE MyProc;
        END IF;
        SET mynew = 'written_off';
    ELSE
        SELECT 117613 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    UPDATE `Charges` SET `Status` = mynew, `Reason` = myreason, `StatusByUserID` = _UserID, `StatusByName` = IFNULL(mybyname, ''), `StatusAt` = NOW()
        WHERE `ChargeID` = _ChargeID;
    -- task 13: its slips are not mailed any more (a link already mailed says "Otkazano" / "Otpisano").
    UPDATE `Slips` SET `MailState` = 'dropped' WHERE `ChargeID` = _ChargeID AND `MailState` = 'queued';
    COMMIT;
    SELECT 'charge' AS _set, _ChargeID AS `ChargeID`, myclub AS `ClubID`, mymember AS `MemberID`, mykind AS `Kind`, myplanno AS `PlanNo`,
        myperiod AS `Period`, myamount AS `AmountCents`, mypaid AS `PaidCents`, mynew AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
