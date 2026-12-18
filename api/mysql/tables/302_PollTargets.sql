USE `naTerenu`;

-- The sections or groups a poll's Scope names (task 24): one row each; 'club' has none (as ClubAnnouncementTargets).
CREATE TABLE IF NOT EXISTS `PollTargets` (
    `PollID`  int(11) UNSIGNED NOT NULL,
    `Kind`    enum('section','group') COLLATE utf8mb4_unicode_ci NOT NULL,
    `RefID`   int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`PollID`, `Kind`, `RefID`),
    KEY `IX_PollTargets_Ref` (`Kind`, `RefID`),
    CONSTRAINT `FK_PollTargets_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
