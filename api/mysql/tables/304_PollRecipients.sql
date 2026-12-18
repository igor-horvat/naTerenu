USE `naTerenu`;

-- WHO A POLL WENT TO (task 24; PLAN §4.15 step 2 "one answer per account", §9 question 27): ONE ROW PER ACCOUNT, fixed when it is
-- asked by PollAudienceFill -- a guardian of two children in the audience is ONE row (Via names both), so they answer once, as
-- themself. AnsweredAt is set ONCE by PollAnswerSet under this row's lock: a second answer is refused (117969), also in parallel.
--   Kinds  parent (a FULL guardian) | player (the member's own account) | coach | board -- never a helper, never a typed contact
--   Via    the members through whom they were reached: [{ MemberID, PersonID, Name, Relation }] (Home's filter per person)
-- HOLDS NO CHOICE: for an anonymous poll this row and the options' tally are all there is. An erase clears UserID and Via.
CREATE TABLE IF NOT EXISTS `PollRecipients` (
    `RecipientID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`       int(11) UNSIGNED NOT NULL,
    `UserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `Kinds`        set('parent','player','coach','board') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Via`          json NULL,
    `Push`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `AnsweredAt`   datetime NULL DEFAULT NULL,
    PRIMARY KEY (`RecipientID`),
    UNIQUE KEY `UK_PollRecipients_User` (`PollID`, `UserID`),
    KEY `IX_PollRecipients_Mine` (`UserID`, `PollID`),
    CONSTRAINT `FK_PollRecipients_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
