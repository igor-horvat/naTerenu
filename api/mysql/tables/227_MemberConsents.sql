USE `naTerenu`;

-- A MEMBER'S CONSENTS (privole; PLAN §3.3 step 3, §5.12, §6 `MemberConsent`; task 11): ONE ROW PER
-- SIGNATURE -- one purpose, one member (one child in one club), yes or no.
--
-- APPEND-ONLY: A ROW IS NEVER UPDATED AND NEVER DELETED. Revoking, giving again, and a new text
-- version each ADD a row. THE CURRENT STATE of a purpose is its NEWEST row (the highest ConsentID);
-- "has this member consent X now?" is MemberConsentCheck, the one place. The only writers are
-- MemberConsentSet (☰ -> Privole) and ClubSignupRequestDecide (an approved sign-up's consents);
-- consents.spec.ts fails on any UPDATE or DELETE of this table in a procedure.
--
--   Purpose      notice             the legal-basis notice was read (NOT a consent: the members list
--                                   is a legal obligation, GDPR čl. 6(1)(c)); always Given 1
--                rules              the club's rules are accepted (TextVersion = the form's
--                                   RulesVersion); always Given 1
--                photos_internal    photos in the group's chat and announcements  (used by task 18)
--                public_web         the club's public website
--                social_media       the club's social media
--                live_stream        live stream of matches
--                recording_archive  the archive of recordings
--                results_names      results published with names
--                minor_vote         a PARENT'S WRITTEN CONSENT that a member aged 14-17 votes in the club (Zakon o
--                                   udrugama čl. 17(4); task 80, PLAN §4.25): only for a member of 14-17, signed by a
--                                   guardian (level full); it counts only where the club's statute lets minors vote
--                volunteering       a PARENT'S WRITTEN CONSENT that a member under 18 volunteers in the club (Zakon o
--                                   volonterstvu čl. 12(1) for 15-17, čl. 13(2) under 15; task 83, PLAN §4.28 step 3):
--                                   only for a member under 18, signed by a guardian (level full); read by VolunteerAgeCheck
--   TextVersion  the version of the text that was on screen (common/legal/consentTexts.ts), stamped
--                by the API, never sent by a client.
--   SignedBy*    who signed: A GUARDIAN (level full) of the child, or the member themself when of
--                full age. A helper never; a 16-17-year-old with an own account not either (PLAN
--                §3.3: the guardian signs until the lawyer says otherwise). The name stays when the
--                account is erased: it is the club's evidence of who consented for the child.
--   DeviceID / AppName / Locale   from which device (the session's), which app, which translation.
CREATE TABLE IF NOT EXISTS `MemberConsents` (
    `ConsentID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Purpose`          enum('notice','rules','photos_internal','public_web','social_media','live_stream','recording_archive','results_names','minor_vote','volunteering') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Given`            tinyint(1) UNSIGNED NOT NULL,
    `TextVersion`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `SignedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignedAs`         enum('guardian','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'guardian',
    `SignedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DeviceID`         char(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AppName`          varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Locale`           varchar(5) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- signup = signed on the sign-up form (SignupRequestID) | app = in ☰ -> Privole
    `Source`           enum('signup','app') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'app',
    `SignupRequestID`  int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ConsentID`),
    KEY `IX_MemberConsents_Member` (`MemberID`, `Purpose`, `ConsentID`),
    KEY `IX_MemberConsents_Club` (`ClubID`, `Purpose`),
    KEY `IX_MemberConsents_Signer` (`SignedByUserID`),
    CONSTRAINT `FK_MemberConsents_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
