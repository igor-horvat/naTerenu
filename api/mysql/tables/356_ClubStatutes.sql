USE `naTerenu`;

-- THE CLUB'S VOTING RULES FROM ITS STATUTE (task 80; PLAN §4.25 step 1, §6 `ClubStatute`): ONE ROW PER VERSION. The app does not
-- hold the statute's text: the president TYPES what the statute says about voting -- who votes, the fee condition, minors, proxies,
-- secret ballots (the bodies, their quorum and electronic voting are StatuteBodies; the majority per kind of decision is
-- StatuteDecisionTypes) -- each with THE ARTICLE it comes from, and A SECOND BOARD MEMBER (the treasurer or the secretary, never the
-- one who typed it) CONFIRMS it. Only a confirmed version counts: a vote is called under the club's confirmed version and keeps it
-- (Votes.StatuteID). A confirmed version is NEVER EDITED: a change is a new draft (Version + 1) and its confirmation turns the
-- one before 'replaced' (no proc updates a confirmed row's rules; votes.spec.ts reads every proc).
--   Status          draft (typed, not confirmed yet: at most one per club) | confirmed (THE rules now: at most one) | replaced
--   AdoptedOn       the day the assembly adopted the statute (or its last change), as the president typed it; NULL = not given
--   Reference       which document it is: "Statut NK Primjer od 12. 3. 2024." (free text, up to 120)
--   VoterCategories who votes in the assembly, by the member's category (ClubMembers.Category); VotersArticle its article
--   FeeRule         none | membership (a membership fee due before the call and not paid excludes) | any (any fee or opening
--                   debt overdue on the day of the call excludes: MemberFeeState); FeeArticle
--   MinorsVote      1 = members aged 14-17 vote, each WITH A PARENT'S WRITTEN CONSENT (MemberConsents 'minor_vote'; Zakon o
--                   udrugama čl. 17(3)-(4)); MinorsArticle
--   ParentVotes     1 = a parent (a full guardian) casts the vote of a member UNDER 14 in the child's name -- only where the
--                   statute says so (RESEARCH §5.2); ParentVotesArticle
--   ProxiesAllowed / ProxyLimit / ProxiesArticle   voting by proxy, and how many proxies one person may hold (task 82 uses it)
--   SecretAllowed / SecretArticle   the statute lets a body vote by secret ballot
-- The article fields hold what the president typed ("12", "12. st. 2."): a rule that ALLOWS something needs its article
-- (voteRules.ts statuteRefusal; 42256). Who typed, confirmed or returned it keeps the name when the account is erased.
CREATE TABLE IF NOT EXISTS `ClubStatutes` (
    `StatuteID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Version`            smallint(5) UNSIGNED NOT NULL,
    `Status`             enum('draft','confirmed','replaced') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
    `AdoptedOn`          date NULL DEFAULT NULL,
    `Reference`          varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `VoterCategories`    set('active','supporting','honorary','executive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active,executive',
    `VotersArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FeeRule`            enum('none','membership','any') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
    `FeeArticle`         varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MinorsVote`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `MinorsArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ParentVotes`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ParentVotesArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ProxiesAllowed`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ProxyLimit`         tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `ProxiesArticle`     varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SecretAllowed`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `SecretArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TypedByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `TypedByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TypedAt`            datetime NOT NULL,
    `UpdatedAt`          datetime NULL DEFAULT NULL,
    `ConfirmedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedByRole`    varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedAt`        datetime NULL DEFAULT NULL,
    `ReturnedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ReturnedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReturnedAt`         datetime NULL DEFAULT NULL,
    `ReturnNote`         varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReplacedAt`         datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`StatuteID`),
    UNIQUE KEY `UK_ClubStatutes_Version` (`ClubID`, `Version`),
    KEY `IX_ClubStatutes_Status` (`ClubID`, `Status`),
    KEY `IX_ClubStatutes_TypedBy` (`TypedByUserID`),
    KEY `IX_ClubStatutes_ConfirmedBy` (`ConfirmedByUserID`),
    KEY `IX_ClubStatutes_ReturnedBy` (`ReturnedByUserID`),
    CONSTRAINT `FK_ClubStatutes_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
