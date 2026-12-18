USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DunningMessageDone`;
DELIMITER $$
CREATE PROCEDURE `DunningMessageDone`(
    IN _SentIDs   JSON,           -- [SentID, ...]: ONE MESSAGE's rows (one payer, one member, one day)
    IN _Result    VARCHAR(8),     -- sent (the mail went) | alerted (push only) | noEmail | failed
    IN _Alert     TINYINT UNSIGNED, -- 1 = write the alert fee_reminder (the step pushes, or no address)
    IN _RequestID VARCHAR(36),    -- the mail's request id (MailLog.RequestID), '' without a mail
    IN _Message   VARCHAR(255)    -- the alert's text, in the payer's language
)
MyProc:BEGIN
    -- THE WORKER, AFTER ONE MESSAGE (task 15; SlipMailDone's pattern): the rows it holds ('sending') take the
    -- result, and with _Alert ONE ALERT fee_reminder goes to the payer (RefID = the member: the app opens that
    -- member's Članarine); its id is kept on the rows. Sets: alerts (0..1), done { Rows, Result }.
    DECLARE mypayer, mymember, mynotif INT UNSIGNED DEFAULT 0;
    DECLARE mytouched INT UNSIGNED DEFAULT 0;
    DECLARE myresult VARCHAR(8) DEFAULT IF(IFNULL(_Result, '') IN ('sent', 'alerted', 'noEmail', 'failed'), _Result, 'failed');
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('DunningMessageDone: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF _SentIDs IS NULL OR JSON_TYPE(_SentIDs) <> 'ARRAY' OR JSON_LENGTH(_SentIDs) = 0 THEN
        SELECT 117010 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT s.`PayerUserID`, s.`MemberID` INTO mypayer, mymember
        FROM `DunningSent` s WHERE s.`SentID` = CAST(JSON_EXTRACT(_SentIDs, '$[0]') AS UNSIGNED) LIMIT 1;
    START TRANSACTION;
    IF IFNULL(_Alert, 0) = 1 AND myresult <> 'failed' AND IFNULL(mypayer, 0) > 0 AND EXISTS (
            SELECT 1 FROM `DunningSent` s INNER JOIN JSON_TABLE(_SentIDs, '$[*]' COLUMNS (`SentID` INT UNSIGNED PATH '$')) j ON j.`SentID` = s.`SentID`
            WHERE s.`State` = 'sending') THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            VALUES (mypayer, NULL, 'fee_reminder', mymember, LEFT(IFNULL(_Message, ''), 255));
        SET mynotif = LAST_INSERT_ID();
    END IF;
    UPDATE `DunningSent` s
        INNER JOIN JSON_TABLE(_SentIDs, '$[*]' COLUMNS (`SentID` INT UNSIGNED PATH '$')) j ON j.`SentID` = s.`SentID`
        SET s.`State` = myresult,
            s.`SentAt` = IF(myresult = 'failed', s.`SentAt`, NOW()),
            s.`MailRequestID` = IF(myresult IN ('sent', 'failed'), LEFT(IFNULL(_RequestID, ''), 36), ''),
            s.`NotificationID` = IF(mynotif > 0, mynotif, s.`NotificationID`),
            s.`ClaimedAt` = NULL
        WHERE s.`State` = 'sending' AND s.`PayerUserID` = mypayer AND s.`MemberID` = mymember;
    SET mytouched = ROW_COUNT();
    COMMIT;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 'done' AS _set, mytouched AS `Rows`, myresult AS `Result`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
