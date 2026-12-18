USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPaymentMailed`;
DELIMITER $$
CREATE PROCEDURE `ClubPaymentMailed`(
    IN _PaymentID INT UNSIGNED,
    IN _Mails     TINYINT UNSIGNED     -- how many payers got the confirmation
)
MyProc:BEGIN
    -- THE CONFIRMATION OF A CASH PAYMENT WAS MAILED (task 14): the API stamps when and to how many, after
    -- ClubCashPaymentAdd (which checked its caller and whether the club may send) answered the payers.
    -- Internal (the API's, after a checked call). Selects nothing.
    UPDATE `Payments` SET `ConfirmationMailedAt` = NOW(), `ConfirmationMails` = LEAST(IFNULL(_Mails, 0), 255)
        WHERE `PaymentID` = _PaymentID AND `Method` = 'cash';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
