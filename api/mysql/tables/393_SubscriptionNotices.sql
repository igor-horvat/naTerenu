USE `naTerenu`;

-- WHAT A CLUB WAS TOLD ABOUT ITS SUBSCRIPTION (task 84, PLAN §4.29), to its president and treasurer:
--   before / after   the one mail before and the one after the last covered day (AboutDay): once per day (UX_SubscriptionNotices_Once),
--                    so a new last day is a new pair. A round in which no mail went is taken back (SubscriptionNoticeDone)
--   switch           told that from AboutDay the features outside its plan are read-only: beta_all_free cannot be turned off while a
--                    club that would lose something was not told at least 30 days before (AdminFlagsSet, 117405). How = mail, or other:
--                    our staff told it another way and typed it in
-- No address and no name of anybody in the club.
CREATE TABLE IF NOT EXISTS `SubscriptionNotices` (
    `NoticeID` int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`   int(11) UNSIGNED NOT NULL,
    `Kind`     enum('before','after','switch') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AboutDay` date NOT NULL,
    `ToldOn`   date NOT NULL,
    `How`      enum('mail','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'mail',
    `Mails`    smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Note`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`NoticeID`),
    UNIQUE KEY `UX_SubscriptionNotices_Once` (`ClubID`, `Kind`, `AboutDay`),
    KEY `IX_SubscriptionNotices_By` (`ByUserID`),
    CONSTRAINT `FK_SubscriptionNotices_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
