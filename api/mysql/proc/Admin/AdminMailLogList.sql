USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminMailLogList`;
DELIMITER $$
CREATE PROCEDURE `AdminMailLogList`(
    IN _ActorUserID INT UNSIGNED,   -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _Query       VARCHAR(100),   -- '' = all. Recipient, subject or body.
    IN _Kind        VARCHAR(30),    -- '' = every kind
    IN _Status      VARCHAR(10),    -- '' | 'sent' | 'failed' | 'suppressed'
    IN _UserID      INT UNSIGNED,   -- 0 = everybody
    IN _From        DATE,           -- NULL = no lower bound
    IN _To          DATE,           -- NULL = no upper bound
    IN _Limit       INT UNSIGNED,
    IN _Offset      INT UNSIGNED
)
MyProc:BEGIN
    -- ADMIN ONLY. The mail log, newest first (DB 29, busLine's AdminMailLogList).
    -- The body comes back as a 400-character preview with a flag when it was cut; the
    -- one-shot links were stripped when the row was written.
    -- Exit codes: 0 ok | 115203 not an admin. data[0] = page, data[1] = { TotalCount }.

    DECLARE mycode      INT DEFAULT 0;
    DECLARE myactorrole INT DEFAULT NULL;
    DECLARE mylike      VARCHAR(120) DEFAULT '%';
    DECLARE mylimit     INT UNSIGNED DEFAULT 50;
    DECLARE myoffset    INT UNSIGNED DEFAULT 0;
    DECLARE mysent      INT DEFAULT NULL;

    SELECT `Role` INTO myactorrole
        FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET mylike   = CONCAT('%', COALESCE(_Query, ''), '%');
    SET mylimit  = LEAST(GREATEST(IFNULL(_Limit, 50), 1), 200);
    SET myoffset = GREATEST(IFNULL(_Offset, 0), 0);
    SET mysent   = CASE COALESCE(_Status, '') WHEN 'sent' THEN 1 WHEN 'failed' THEN 0 WHEN 'suppressed' THEN 2 ELSE NULL END;

    SELECT
        m.`MailLogID`, m.`RequestID`, m.`Kind`, m.`ToMail`, m.`UserID`, m.`Subject`, m.`Sent`,
        m.`MessageID`, m.`Reason`, m.`Attachment`, m.`DateLC`,
        LEFT(m.`BodyText`, 400)                                   AS BodyPreview,
        (CHAR_LENGTH(IFNULL(m.`BodyText`, '')) > 400)             AS BodyTruncated
    FROM `MailLog` m
    WHERE (COALESCE(_Query, '') = '' OR m.`ToMail` LIKE mylike OR m.`Subject` LIKE mylike OR m.`BodyText` LIKE mylike)
      AND (COALESCE(_Kind, '') = '' OR m.`Kind` = _Kind)
      AND (mysent IS NULL OR m.`Sent` = mysent)
      AND (IFNULL(_UserID, 0) = 0 OR m.`UserID` = _UserID)
      AND (_From IS NULL OR m.`DateLC` >= _From)
      AND (_To   IS NULL OR m.`DateLC` <  _To + INTERVAL 1 DAY)
    ORDER BY m.`MailLogID` DESC
    LIMIT mylimit OFFSET myoffset;

    SELECT COUNT(*) AS TotalCount
    FROM `MailLog` m
    WHERE (COALESCE(_Query, '') = '' OR m.`ToMail` LIKE mylike OR m.`Subject` LIKE mylike OR m.`BodyText` LIKE mylike)
      AND (COALESCE(_Kind, '') = '' OR m.`Kind` = _Kind)
      AND (mysent IS NULL OR m.`Sent` = mysent)
      AND (IFNULL(_UserID, 0) = 0 OR m.`UserID` = _UserID)
      AND (_From IS NULL OR m.`DateLC` >= _From)
      AND (_To   IS NULL OR m.`DateLC` <  _To + INTERVAL 1 DAY);

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
