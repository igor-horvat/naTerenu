USE `naTerenu`;

-- The mail log (DB 29, 2026-10-13; busLine's MailLog). One row per transactional mail
-- the API tried to send -- sent, failed, or suppressed because sending is off -- so
-- "did this person get their link?" has an answer a fortnight later, after the daily
-- log files have been read past.
--
-- What it deliberately does NOT hold:
--   * the HTML body -- the plain text is enough to read, and smaller;
--   * one-shot links -- MailLogAdd strips verifyemail / newpassword / invite tokens
--     IN THE DATABASE before the row is written: a table of live reset links would be
--     a table of account takeovers;
--   * an attachment -- only its file name (the data export is never stored);
--   * a foreign key to Users -- the address is the truth of a delivery, and an erase
--     must remove these rows without the constraint deciding for it.
--
-- Personal data: the recipient's address and the mail's text. It is in the person's
-- data export (UserDataExportGet 'mailLog') and deleted by AdminUserErase; the mail
-- confirming an erase is logged with no address and no body ('account_erased').
-- Retention: 12 months (MailLogPrune, nightly).
CREATE TABLE `MailLog` (
    `MailLogID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    -- The API's request counter: joins to the request log and to AdminActions.
    `RequestID`  varchar(36)  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- From the call site (MailKind in mail.service.ts), never derived from the subject.
    `Kind`       varchar(30)  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `ToMail`     varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- Resolved by MailLogAdd from the address; NULL for a mailbox with no account.
    `UserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `Subject`    varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- 1 sent (the SMTP server accepted it -- not proof of delivery), 0 failed,
    -- 2 suppressed (sending is off in this profile: mails.spamanje / no credentials).
    `Sent`       tinyint(3) UNSIGNED NOT NULL DEFAULT 0,
    `MessageID`  varchar(190) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Reason`     varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `BodyText`   text COLLATE utf8mb4_unicode_ci,
    `Attachment` varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `DateLC`     datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MailLogID`),
    KEY `IX_MailLog_ToMail` (`ToMail`, `MailLogID`),
    KEY `IX_MailLog_User` (`UserID`, `MailLogID`),
    KEY `IX_MailLog_Kind` (`Kind`, `MailLogID`),
    KEY `IX_MailLog_Date` (`DateLC`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
