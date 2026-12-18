USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SlipMailDone`;
DELIMITER $$
CREATE PROCEDURE `SlipMailDone`(
    IN _Items     JSON,           -- [{ SlipID, Hash }]: ONE MAIL's slips (one payer, one member); Hash = SHA-256 of the link's token ('' = none)
    IN _Result    VARCHAR(8),     -- sent | noEmail | failed
    IN _RequestID VARCHAR(36),    -- the mail's request id (MailLog.RequestID)
    IN _Message   VARCHAR(255)    -- the alert's text in the payer's language ('NK Primjer: Luka H., 36,00 €')
)
MyProc:BEGIN
    -- THE WORKER, AFTER ONE MAIL (task 13; PLAN §4.4 step 4 "the app shows an alert and push"):
    --   sent     every slip of it is 'sent' with ITS TOKEN'S HASH (stored only now: no token of an
    --            unsent mail exists anywhere) and the mail's request id
    --   noEmail  the payer has no address: 'noEmail', no token
    --   failed   'failed', no token ("Pošaljite neposlane" queues it again); no alert
    -- sent and noEmail write ONE ALERT slip_new to the payer (RefID = the member: the app opens that
    -- member's Članarine). Only rows the worker holds ('sending') are touched.
    -- Sets: alerts (0..1).
    DECLARE mypayer, mymember, mynotif INT UNSIGNED DEFAULT 0;
    DECLARE mytouched INT UNSIGNED DEFAULT 0;
    DECLARE myresult VARCHAR(8) DEFAULT IF(IFNULL(_Result, '') IN ('sent', 'noEmail', 'failed'), _Result, 'failed');
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('SlipMailDone: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF _Items IS NULL OR JSON_TYPE(_Items) <> 'ARRAY' OR JSON_LENGTH(_Items) = 0 THEN
        SELECT 117010 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT s.`PayerUserID`, s.`MemberID` INTO mypayer, mymember
        FROM `Slips` s WHERE s.`SlipID` = CAST(JSON_UNQUOTE(JSON_EXTRACT(_Items, '$[0].SlipID')) AS UNSIGNED) LIMIT 1;
    START TRANSACTION;
    UPDATE `Slips` s
        INNER JOIN JSON_TABLE(_Items, '$[*]' COLUMNS (`SlipID` INT UNSIGNED PATH '$.SlipID', `Hash` VARCHAR(64) PATH '$.Hash')) j
            ON j.`SlipID` = s.`SlipID`
        SET s.`MailState` = myresult,
            s.`TokenHash` = IF(myresult = 'sent' AND j.`Hash` REGEXP '^[0-9a-f]{64}$', j.`Hash`, NULL),
            s.`MailedAt` = IF(myresult = 'failed', s.`MailedAt`, NOW()),
            s.`MailRequestID` = IF(myresult = 'sent', LEFT(IFNULL(_RequestID, ''), 36), s.`MailRequestID`),
            s.`ClaimedAt` = NULL
        WHERE s.`MailState` = 'sending' AND s.`PayerUserID` = mypayer AND s.`MemberID` = mymember;
    SET mytouched = ROW_COUNT();
    IF mytouched > 0 AND myresult IN ('sent', 'noEmail') AND IFNULL(mypayer, 0) > 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            VALUES (mypayer, NULL, 'slip_new', mymember, LEFT(IFNULL(_Message, ''), 255));
        SET mynotif = LAST_INSERT_ID();
    END IF;
    COMMIT;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 'done' AS _set, mytouched AS `Slips`, myresult AS `Result`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
