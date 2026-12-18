USE `naTerenu`;

-- One row per "delete my account" request (ported from busLine). The queue staff
-- work through in the console (/user/admin/deletion-requests) and the evidence that
-- the erasure was asked for by somebody entitled to ask.
--
-- The request is NOT the erasure. The app files a row here and nothing is
-- destroyed; the erasure is staff's AdminUserErase afterwards. That gap is the
-- design (busLineApi docs/PLAN-data-deletion.md §8): the erase cannot be
-- undone, the published policy promises 30 days rather than "instantly", and
-- Apple 5.1.1(v) requires the request to START in the app, not to complete there.
--
-- NO ACTION on the UserID foreign key, exactly like UserConsents and for the same
-- reason: the erasure anonymises the Users row in place and this table is the
-- record of why. Evidence that deletes itself with its subject is not evidence.
--
-- ProcessedByUserID deliberately has NO foreign key at all -- the same choice
-- AdminActions makes. The admin who ran an erasure may later be erased
-- themselves, and the record of who acted has to outlive their account.
--
-- There is NO unique key on (UserID, Status), which looks like the obvious guard
-- and is wrong: somebody may request, change their mind and withdraw, then
-- request again months later. Both rows are true. "One OPEN request per user" is
-- enforced in UserDeletionRequestCreate instead, where a second attempt can
-- return the existing RequestID rather than fail.
CREATE TABLE IF NOT EXISTS `DataDeletionRequests` (
    `RequestID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserID`            int(11) UNSIGNED NOT NULL,
    `RequestedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Free text from the app. Optional -- a reason cannot be a condition of
    -- exercising the right, so nothing requires it.
    `Reason`            varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- 'app' | 'email' | 'console'. A request that arrived in the mailbox is a
    -- first-class row entered by an admin, not a special case handled elsewhere:
    -- the 30-day clock is identical and the queue has to show both.
    `Source`            varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'app',
    -- 0 = open, 1 = erased, 2 = refused, 3 = withdrawn by the user.
    `Status`            tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    -- Stamped when a data export is taken for this person. busLine's AdminUserErase
    -- REFUSES while this is NULL: the record has to exist before it stops existing.
    `ExportedAt`        datetime DEFAULT NULL,
    `ProcessedByUserID` int(11) UNSIGNED DEFAULT NULL,
    `ProcessedAt`       datetime DEFAULT NULL,
    `ProcessedNote`     varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`RequestID`),
    -- The queue reads by status and age; the user screens read by user.
    KEY `IX_DataDeletionRequests_Status` (`Status`, `RequestedAt`),
    KEY `IX_DataDeletionRequests_User` (`UserID`, `RequestID`),
    CONSTRAINT `FK_DataDeletionRequests_Users` FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
