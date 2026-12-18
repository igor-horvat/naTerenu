USE `weAndMe`;

CREATE TABLE `Plans` (
    `PlanID`              tinyint(3) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PlanName`            varchar(30)  COLLATE utf8mb4_unicode_ci NOT NULL,
    -- Household members, the owner included. Checked against the OWNER's plan, not
    -- the invitee's -- one family, one bill. Enforced inside HouseholdInviteCreate
    -- and again inside HouseholdInviteAccept.
    `MaxMembers`          smallint(5) UNSIGNED NULL DEFAULT NULL,
    -- How many modules may be switched on at once. NULL = all of them, including
    -- every module added later -- which is exactly what Family sells. Free is 3,
    -- chosen in UserModules. devel-PLAN-weAndMe.md section 2.2.
    `MaxModules`          tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `PriceMonthly`        decimal(6,2) NOT NULL DEFAULT '0.00',
    -- The yearly list price (ver14_to_ver15). Same rules as PriceMonthly below.
    `PriceYearly`         decimal(6,2) NOT NULL DEFAULT '0.00',
    `DateLC`              timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PlanID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- MaxMessages and MaxBirthdays used to live here. They are gone: a per-module
-- allowance now lives in exactly one place, Modules.FreeQuota, and owning a module
-- makes it unlimited. The same number in two tables is the bug found a year later,
-- when one of them is updated and the other is not.
--
-- Plan ids are never renumbered. PlanID 2 was 'Pro', then 'Full', and since
-- ver14_to_ver15 is 'Family' -- RENAMED each time rather than replaced, because live
-- UserSubscription and history rows point at it. PlanIDs 3 and 4 were 'Pick 2' and
-- 'Pick 4' (rev 2's pick-N tiers). They were retired before they were ever sold and
-- are NEVER REUSED: an id that comes back with a new meaning rewrites every old
-- SubscriptionHistory row that mentions it.
--
-- PlanID 5 is Plus (ver25_to_ver26, owner 2026-10-12): every module for a household of
-- ONE -- MaxMembers 1 is the whole rule; a Plus owner cannot invite anybody (103003).
-- Cheaper than Family, below it in the store group (Plus 1 < Family 2).
--
-- PriceMonthly / PriceYearly are LIST PRICES IN EUROS and a display hint only (ver12_to_ver13).
-- Nobody is charged it: plans are sold in the App Store / Google Play, the store
-- owns the price in the buyer's own currency, and the app shows the store's
-- localized price. This column is what the website quotes and what the app shows
-- when the store cannot be asked. Keep it on the store's price point.
--
-- NULL = unlimited, everywhere in this schema.
INSERT INTO `Plans`
    (`PlanID`, `PlanName`, `MaxMembers`, `MaxModules`, `PriceMonthly`, `PriceYearly`)
VALUES
    (1, 'Free',   4,    3,    0.00,  0.00),
    (2, 'Family', NULL, NULL, 3.99, 34.99),
    (5, 'Plus',   1,    NULL, 2.49, 21.99);

-- Free holds THREE modules (ver13_to_ver14, owner 2026-10-11): the app is free
-- until the store products go live, and what Free buys is a choice of three. The
-- rest are read-only until chosen -- Modules.FreeQuota is 0 everywhere -- and the
-- choice may change once a month (UserModuleSet's swap rule).
--
-- Family holds EVERY module (ver14_to_ver15, owner 2026-10-11), with the first month
-- free: an introductory offer set on both store products, run and enforced by the
-- stores. Nothing here describes the trial -- UserSubscription.IsTrial records that
-- a subscription is in it.
