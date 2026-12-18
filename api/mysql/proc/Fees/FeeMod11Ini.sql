USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FeeMod11Ini`;
DELIMITER $$
CREATE PROCEDURE `FeeMod11Ini`(
    IN  _Digits VARCHAR(40),         -- digits only
    OUT _K      TINYINT UNSIGNED     -- the check digit; NULL when _Digits is empty or not digits
)
MyProc:BEGIN
    -- MOD11INI, FINA's check digit "za inicijalne modele" (HR01; PLAN §4.4 step 1; task 12): weigh
    -- the digits FROM THE RIGHT with 2, 3, 4, ... (the weight keeps growing), sum the products,
    -- divide by 11; remainder 0 or 1 -> 0, else 11 - remainder. FINA's examples: 10230578901 -> 6
    -- (written "HR01 102 - 3057 - 89016"), 33444555666 -> 9. mod11ini() in fees/feeReference.ts
    -- is the same loop; fees.db.spec.ts runs both on the examples and on random input.
    -- Internal: selects nothing.
    DECLARE myi INT DEFAULT 0;
    DECLARE myw INT DEFAULT 2;
    DECLARE mysum INT DEFAULT 0;
    DECLARE myrem INT DEFAULT 0;
    SET _K = NULL;
    IF IFNULL(_Digits, '') NOT REGEXP '^[0-9]+$' THEN
        LEAVE MyProc;
    END IF;
    SET myi = CHAR_LENGTH(_Digits);
    WHILE myi > 0 DO
        SET mysum = mysum + CAST(SUBSTRING(_Digits, myi, 1) AS UNSIGNED) * myw;
        SET myw = myw + 1;
        SET myi = myi - 1;
    END WHILE;
    SET myrem = mysum MOD 11;
    SET _K = IF(myrem <= 1, 0, 11 - myrem);
END $$

DELIMITER ;
