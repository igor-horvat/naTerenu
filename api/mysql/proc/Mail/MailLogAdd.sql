USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MailLogAdd`;
DELIMITER $$
CREATE PROCEDURE `MailLogAdd`(
    IN _RequestID  VARCHAR(36),
    IN _Kind       VARCHAR(30),
    IN _ToMail     VARCHAR(190),
    IN _Subject    VARCHAR(255),
    IN _Sent       TINYINT UNSIGNED,    -- 1 sent | 0 failed | 2 suppressed
    IN _MessageID  VARCHAR(190),
    IN _Reason     VARCHAR(255),
    IN _BodyText   TEXT,
    IN _Attachment VARCHAR(255)
)
MyProc:BEGIN
    -- Records one transactional mail (DB 29, busLine's MailLogAdd).
    --
    -- Deliberately FORGIVING: this runs alongside a real send and a failure to record
    -- must never take the send with it. No exit code, no refusal; callers do not check
    -- a result. The worst case is a missing row.
    --
    -- UserID is resolved HERE from the address, so no caller looks it up and a mailbox
    -- with no account gets NULL. A convenience, not the key: there is no foreign key.
    --
    -- ONE-SHOT LINKS ARE STRIPPED HERE, not trusted to be absent: a verification or
    -- reset mail exists to carry a single-use credential, and a table of those is a
    -- table of account takeovers. The invitation link (invite/<token>) is one too, and so is the
    -- slip by link (/u/<token>, task 13: it shows a member's debt). A new
    -- mailed link with a token is added here AND in common/mails/mailLog.ts. `$1`, not `\1`:
    -- MySQL 8's REGEXP_REPLACE takes $N for a group (busLine's first version wrote a
    -- literal "1").
    DECLARE myuserid INT UNSIGNED DEFAULT NULL;
    DECLARE mybody   TEXT DEFAULT NULL;

    IF _ToMail IS NULL OR _ToMail = '' THEN
        LEAVE MyProc;
    END IF;

    SELECT `UserID` INTO myuserid FROM `Users` WHERE `Email` = _ToMail ORDER BY `UserID` LIMIT 1;

    SET mybody = REGEXP_REPLACE(
        IFNULL(_BodyText, ''),
        '(verifyemail|newpassword|invite|/u)/[0-9a-fA-F-]{16,}',
        '$1/[link removed from the log]'
    );
    -- A token shown on its own (the reset mail prints its code for the app): every
    -- token we mail is a UUID, and nothing else in a mail is one.
    SET mybody = REGEXP_REPLACE(
        mybody,
        '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}',
        '[code removed from the log]'
    );

    INSERT INTO `MailLog`
        (`RequestID`, `Kind`, `ToMail`, `UserID`, `Subject`, `Sent`, `MessageID`, `Reason`, `BodyText`, `Attachment`)
    VALUES
        (IFNULL(_RequestID, ''), IFNULL(NULLIF(_Kind, ''), 'other'), _ToMail, myuserid,
         IFNULL(_Subject, ''), IF(_Sent IN (0, 1, 2), _Sent, 0),
         _MessageID, _Reason, NULLIF(mybody, ''), _Attachment);
END $$
DELIMITER ;
