import {
    ValidatorConstraint,
    ValidatorConstraintInterface
    // ValidationArguments,
} from 'class-validator';

@ValidatorConstraint({ name: 'customPassword', async: false })
export class CustomPassword implements ValidatorConstraintInterface {
    validate(text: string /*, args: ValidationArguments*/) {
        const isval =
            /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d!@#$%^&*()_+-={}"':;?/>.<,[\]\\]{8,}$/.test(
                String(text)
            );
        return isval;
    }

    // defaultMessage(args: ValidationArguments) {
    //     // here you can provide default error message if validation failed
    //     return 'Text ($value) is too short or too long!';
    // }
}
