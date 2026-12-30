USE `naTerenu`;

-- A SESSION OF A BODY IN THE ROOM AND ONLINE (sjednica skupštine / upravnog odbora / nadzornog odbora; task 82, PLAN §4.27): one row
-- per session, beside its `Votes` row (Mode 'session': the call's number, the roll frozen on the call day, files, objections, the
-- cancel and the chain are task 80-81's). What the statute says is COPIED HERE AT THE CALL (a later statute changes nothing):
--   Regular        1 = the regular (annual) assembly: its minutes go to the county office (Zakon o udrugama cl. 19(1) podst. 4)
--   Place          the room (the invitation's "mjesto")
--   Remote / RemoteArticle / OnlineUrl   members may take part from a distance only where the statute's body says so
--                  (StatuteBodies.Remote); the link of the meeting typed by the board, shown only to the roll's people
--   ProxiesAllowed / ProxyLimit / ProxiesArticle   the statute's proxies (ClubStatutes): none = no proxy at this session
--   TieRule / TieArticle, WaitMinutes / WaitQuorum / WaitArticle   the body's tie and wait rules (StatuteBodies)
--   Chair / Recorder / Verifier1 / Verifier2   predsjedavajući, zapisničar, dva ovjerovitelja (AssemblyOfficersSet): a member of
--                  the roll (MemberID) or a guest by name; their names stay when an account is erased (the minutes name them)
--   WaitStartedAt  "Čekamo kvorum": the statute's wait began (AssemblyWait); after WaitMinutes a round may open with WaitQuorum
--   PostponeReason why it was postponed (Votes.Status 'postponed'); RepeatOfVoteID the postponed session a new call repeats
CREATE TABLE IF NOT EXISTS `Assemblies` (
    `VoteID`              int(11) UNSIGNED NOT NULL,
    `Regular`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Place`               varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Remote`              tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `RemoteArticle`       varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OnlineUrl`           varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ProxiesAllowed`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ProxyLimit`          tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `ProxiesArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TieRule`             enum('not_adopted','repeat','chair') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'not_adopted',
    `TieArticle`          varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WaitMinutes`         smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `WaitQuorum`          enum('none','third','half') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
    `WaitArticle`         varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ChairMemberID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ChairName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RecorderMemberID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `RecorderName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Verifier1MemberID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `Verifier1Name`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Verifier2MemberID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `Verifier2Name`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OfficersAt`          datetime NULL DEFAULT NULL,
    `WaitStartedAt`       datetime NULL DEFAULT NULL,
    `PostponeReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RepeatOfVoteID`      int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`VoteID`),
    KEY `IX_Assemblies_Repeat` (`RepeatOfVoteID`),
    CONSTRAINT `FK_Assemblies_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
