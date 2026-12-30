USE `naTerenu`;

-- THE BODIES A STATUTE VERSION NAMES (task 80; PLAN §4.25 step 1): one row per body that EXISTS in the club. The assembly
-- (skupština) always does (Zakon o udrugama čl. 16); the board (upravni odbor) and the supervisory board (nadzorni odbor) where the
-- statute has them. Part of its version: never changed once the version is confirmed (ClubStatutes).
--   Article        the article that sets the body up ("20")
--   Quorum         none | third (at least a third of those with the right to vote) | half (MORE than half) | two_thirds (at
--                  least two thirds); QuorumArticle its article (needed unless none)
--   EVote          1 = THE STATUTE LETS THIS BODY VOTE ELECTRONICALLY (asynchronously, in the app); EVoteArticle its article.
--                  0 = A VOTE OF THIS BODY IN THE APP IS ONLY A CONSULTATION, never a decision (Zakon o udrugama čl. 13(3);
--                  RESEARCH §5.2): Votes.Binding is copied from here when the vote is called
--   NoticeDays     task 81: how many days before a vote of this body opens it must be called (the statute's "poziv se dostavlja
--                  najmanje N dana prije"; 0..90, 0 = the statute sets none); NoticeArticle its article (needed above 0)
--   Remote         task 82: 1 = the statute lets members TAKE PART IN A SESSION OF THIS BODY FROM A DISTANCE (online: a hybrid
--                  session); RemoteArticle its article. 0 = a session is in the room only (a phone in the room still votes)
--   TieRule        task 82: what the statute says of an equal number of votes -- not_adopted (the proposal falls; the default,
--                  the app's proposal) | repeat (the vote is repeated once; an election between the tied candidates) | chair (the
--                  chair's vote decides; a secret round is repeated instead); TieArticle
--   WaitMinutes / WaitQuorum   task 82: with no quorum at the session's start the statute's wait ("sjednica se odgađa za 30 minuta,
--                  nakon čega se pravovaljano odlučuje ako je prisutna trećina članova"): 0 = none; the quorum after it (none, a
--                  third, more than half); WaitArticle
CREATE TABLE IF NOT EXISTS `StatuteBodies` (
    `StatuteID`      int(11) UNSIGNED NOT NULL,
    `Body`           enum('assembly','board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Article`        varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Quorum`         enum('none','third','half','two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'half',
    `QuorumArticle`  varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EVote`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `EVoteArticle`   varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NoticeDays`     tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `NoticeArticle`  varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Remote`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `RemoteArticle`  varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TieRule`        enum('not_adopted','repeat','chair') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'not_adopted',
    `TieArticle`     varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WaitMinutes`    smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `WaitQuorum`     enum('none','third','half') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
    `WaitArticle`    varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`StatuteID`, `Body`),
    CONSTRAINT `FK_StatuteBodies_ClubStatutes`
        FOREIGN KEY (`StatuteID`) REFERENCES `ClubStatutes` (`StatuteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
