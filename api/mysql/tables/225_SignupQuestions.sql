USE `naTerenu`;

-- THE CLUB'S OWN QUESTIONS ON THE SIGN-UP FORM (PLAN §3.3 step 2, §6 `SignupQuestion`; task 11):
-- e.g. shirt size, previous club. Kind: text | choice (Options: a JSON array of texts) | yesno.
-- At most 20 per club, in Ord. ClubSignupFormSave writes the whole list (a question keeps its id
-- while it is on the list). A request keeps its answers WITH the question's label as it was asked
-- (SignupRequests.Answers), so removing a question never empties an old request.
CREATE TABLE IF NOT EXISTS `SignupQuestions` (
    `QuestionID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `Ord`         tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `Kind`        enum('text','choice','yesno') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'text',
    `Label`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Options`     json NULL DEFAULT NULL,
    `Required`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`QuestionID`),
    KEY `IX_SignupQuestions_Club` (`ClubID`, `Ord`),
    CONSTRAINT `FK_SignupQuestions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
