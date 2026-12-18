import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { useUserService } from '@library/services/userService';
import { Field, Notice } from '@/components/ui';

// POST /user/forgotpassword. The API mails a link built from
// configEnv.<env>.fixLinks.newPasswordLink, which for the dev profile is
// https://naterenu.app/newpassword/<uuid> — the PUBLIC naTerenuWeb
// site, not this console. This screen only asks the API to send the mail; the
// form that actually sets the password lives there, in one implementation shared
// with the phone apps.
export const ForgotPasswordScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { forgotPassword } = useUserService();

    const [email, setEmail] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);

    const onSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy) return;

        setError(null);
        setBusy(true);
        const result = await forgotPassword({ Email: email.trim() });
        setBusy(false);

        if (result.success) {
            setSent(true);
        } else {
            setError(result.error ?? t('forgotPassword.failed'));
        }
    };

    if (sent) {
        return (
            <div className="centered">
                <div className="authcard">
                    <div className="authcard__head">
                        <span className="authcard__icon" aria-hidden="true">✉️</span>
                        <h1 className="authcard__title">{t('forgotPassword.sentTitle')}</h1>
                        <p className="authcard__sub">
                            <Trans
                                t={t}
                                i18nKey="forgotPassword.sentBody"
                                values={{ email }}
                                components={{ strong: <strong /> }}
                            />
                        </p>
                    </div>
                    <Link className="btn btn--block" to="/login">{t('forgotPassword.backToSignIn')}</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="centered">
            <div className="authcard">
                <div className="authcard__head">
                    <h1 className="authcard__title">{t('forgotPassword.title')}</h1>
                    <p className="authcard__sub">{t('forgotPassword.subtitle')}</p>
                </div>

                {error ? <Notice kind="error">{error}</Notice> : null}

                <form className="authcard__form" onSubmit={onSubmit}>
                    <Field label={t('forgotPassword.email')} htmlFor="fp-email">
                        <input
                            id="fp-email" className="input" type="email" autoComplete="username"
                            required autoFocus value={email} disabled={busy}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </Field>

                    <button className="btn btn--block" type="submit" disabled={busy || !email}>
                        {busy ? t('forgotPassword.sending') : t('forgotPassword.send')}
                    </button>
                </form>

                <div className="authcard__links">
                    <Link to="/login">{t('forgotPassword.backToSignIn')}</Link>
                </div>
            </div>
        </div>
    );
};
