USE `weAndMe`;
DROP procedure IF EXISTS `PlansGet`;
DELIMITER $$
CREATE PROCEDURE `PlansGet`()
PlansGet:BEGIN
    -- The tier list, for the upgrade screen and the public pricing page.
    --
    -- It exists so the tiers are read from ONE place. They were hardcoded in the phone
    -- app's UpgradeScreen and duplicated again in weAndMeWeb's Plans.tsx, with nothing
    -- keeping either in step with this table -- so a price change meant remembering
    -- three edits, and forgetting one meant quoting a price nobody is charged.
    --
    -- Public: a signed-out visitor deciding whether to sign up has to see it, and it
    -- carries no user data.
    --
    -- There is no Activity column here, unlike Modules: every row in Plans is a tier
    -- that can be bought. Retiring one means adding that column rather than deleting
    -- the row, because UserSubscription and SubscriptionHistory both reference it.
    --
    -- Exit codes: 0 ok.
    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

    SELECT
        `PlanID`,
        `PlanName`,
        `PriceMonthly`,
        `PriceYearly`,
        -- NULL = unlimited. Do not collapse it to 0: 0 means a tier that holds NO
        -- modules, which is exactly what Free is, and the two render differently.
        `MaxModules`,
        `MaxMembers`
    FROM `Plans`
    ORDER BY `PriceMonthly`, `PlanID`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
