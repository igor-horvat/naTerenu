USE `naTerenu`;

-- THE CLUB'S SIGN-UP FORM (PLAN §3.3, §6 `SignupForm`; task 11): one row per club, kept by the
-- president or the secretary in the console ("Upisi -> Obrazac"; ClubSignupFormSave). The form is
-- <app>/k/<slug>/upis: readable signed out, sent with an account (SignupRequestCreate).
--   Open             1 = the form takes requests. Only in an ACTIVE club does anybody outside see it.
--   IntroText        the club's own words above the form.
--   ConsentPurposes  which of the OPTIONAL consent purposes the form asks (and "Privole" shows), as
--                    'photos_internal,public_web,...' (common/legal/consentTexts.ts). The legal-basis
--                    notice and the club's rules are always asked: they are required to join.
--   RulesText / RulesFileS3Key   the club's rules, as a text or as one PDF (a private key under
--                    clubs/<ClubID>/; S3ReferencedKeysGet lists it). RulesVersion is stamped (UTC,
--                    'YYYY-MM-DD HH:MM:SS') every time either changes: it is THE TEXT VERSION a 'rules'
--                    consent row keeps.
--   Page*            what the club's public page <web>/k/<slug> shows besides the name, when
--                    Clubs.PublicPage is on (PLAN §2.6): the logo, the sports, the groups that take
--                    new members, the contact. Never a member's name.
-- The groups that take new members are ClubGroups.TakesNewMembers; the questions are SignupQuestions.
CREATE TABLE IF NOT EXISTS `SignupForms` (
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Open`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `IntroText`        varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConsentPurposes`  varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'photos_internal,public_web,social_media,live_stream,recording_archive,results_names',
    `RulesText`        text COLLATE utf8mb4_unicode_ci NULL,
    `RulesFileS3Key`   varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `RulesFileName`    varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RulesVersion`     varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PageLogo`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `PageSports`       tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `PageGroups`       tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `PageContact`      tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_SignupForms_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
