USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SlipsMakeForCharge`;
DELIMITER $$
CREATE PROCEDURE `SlipsMakeForCharge`(
    IN  _ChargeID INT UNSIGNED,
    IN  _Replace  TINYINT UNSIGNED,   -- 1 = the charge's amount changed: its live slips are replaced by new ones
    OUT _Made     INT UNSIGNED,       -- new slips queued
    OUT _Why      VARCHAR(12)         -- '' | setup | noAccount | notPayable | noPayer: why nothing (more) was made
)
MyProc:BEGIN
    -- THE ONE PLACE A SLIP IS MADE (PLAN §4.4 steps 4 and 7; task 13): one per PAYER of the charge's
    -- member (MemberPayersFill: the member of full age, the named payer, else every guardian; NEVER a
    -- minor's own address), queued for the worker (SlipMailWorker: the mail with the PDF and the link,
    -- the alert, the push). Called INSIDE THE CALLER'S TRANSACTION by ChargeRunIssueDo (through
    -- SlipsMakeForRun), ClubChargeIssueOne, FeeOpeningInsert (an opening debt), ClubChargeEdit (a
    -- changed amount: _Replace 1) and ClubSlipsSend ("Pošaljite neposlane").
    --   * NOTHING IN SETUP: the club must be allowed to send to parents (ClubSendCheck 'parents');
    --     a club in setup gets no slip at all -- the board sees the sample (ClubSlipSampleGet), and
    --     after "go active" the treasurer sends what is open with "Pošaljite neposlane".
    --   * No default account: nothing (117624 is the routes' answer; srv says what is missing).
    --   * Only a charge a slip is for and that is still open (SlipCharges.SlipState 'open').
    --   * A payer who already has a live slip of this charge gets none more.
    --   * The slips of the CANCELLED charge this one replaces (the same member, plan and period;
    --     a season plan or an opening in any period) are marked replaced: their links say
    --     "Zamijenjeno", a queued mail of theirs is dropped.
    -- Internal: selects nothing.
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(12) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Made = 0, _Why = '';
    SELECT v.`ClubID`, v.`MemberID`, v.`SlipState` INTO myclub, mymember, mystate FROM `SlipCharges` v WHERE v.`ChargeID` = _ChargeID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SET _Why = 'notPayable'; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SET _Why = 'setup'; LEAVE MyProc;
    END IF;
    IF mystate = 'noAccount' THEN
        SET _Why = 'noAccount'; LEAVE MyProc;
    END IF;
    IF mystate <> 'open' THEN
        SET _Why = 'notPayable'; LEAVE MyProc;
    END IF;
    IF IFNULL(_Replace, 0) = 1 THEN
        UPDATE `Slips` SET `ReplacedAt` = NOW(), `MailState` = IF(`MailState` = 'queued', 'dropped', `MailState`)
            WHERE `ChargeID` = _ChargeID AND `ReplacedAt` IS NULL;
    END IF;
    CALL `MemberPayersFill`(mymember);
    INSERT INTO `Slips` (`ClubID`, `ChargeID`, `MemberID`, `PayerUserID`, `Via`, `MailState`)
        SELECT myclub, _ChargeID, mymember, t.`UserID`, t.`Via`, 'queued' FROM `tmpMemberPayers` t
        WHERE NOT EXISTS (SELECT 1 FROM `Slips` s WHERE s.`ChargeID` = _ChargeID AND s.`PayerUserID` = t.`UserID` AND s.`ReplacedAt` IS NULL)
        ORDER BY t.`UserID`;
    SET _Made = ROW_COUNT();
    IF NOT EXISTS (SELECT 1 FROM `tmpMemberPayers`) THEN
        SET _Why = 'noPayer';
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpMemberPayers`;
    -- The cancelled charge this one replaces: its live slips are replaced (by this payer's new one).
    UPDATE `Slips` o
        INNER JOIN `Charges` oc ON oc.`ChargeID` = o.`ChargeID`
        INNER JOIN `Charges` nc ON nc.`ChargeID` = _ChargeID
        LEFT JOIN `FeePlans` p ON p.`FeePlanID` = nc.`FeePlanID`
        LEFT JOIN `Slips` n ON n.`ChargeID` = _ChargeID AND n.`PayerUserID` = o.`PayerUserID` AND n.`ReplacedAt` IS NULL
        SET o.`ReplacedAt` = NOW(), o.`ReplacedBySlipID` = n.`SlipID`, o.`MailState` = IF(o.`MailState` = 'queued', 'dropped', o.`MailState`)
        WHERE o.`ReplacedAt` IS NULL AND oc.`Status` = 'cancelled' AND oc.`MemberID` = nc.`MemberID` AND oc.`Kind` = nc.`Kind`
          AND oc.`PlanNo` = nc.`PlanNo` AND oc.`ChargeID` < nc.`ChargeID`
          AND (oc.`Period` = nc.`Period` OR p.`Rhythm` = 'season' OR nc.`Kind` = 'opening');
END $$

DELIMITER ;
