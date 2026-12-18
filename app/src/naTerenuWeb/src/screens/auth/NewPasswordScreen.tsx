import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useUserService } from '@library/services/userService';
import { Field, Notice } from '@/components/ui';
import { ensureErrorCodes } from '@/i18n';
import { useSiteMeta } from '@/components/SiteMeta';
import { PASSWORD_RE, UUID_RE } from '@/utils/password';

// Target of the mailed reset link: /newpassword/<uuid>, built by the API from
// fixLinks.newPasswordLink. The app and the console both send people here (the console keeps
// its own "forgot password" form, but the mail it triggers carries this URL). Ported from
// weAndMe's site. A token page: noindex (PLAN §2.6).

export const NewPasswordScreen: React.FC = () => {
    const { uuid } = useParams<{ uuid: string }>();
    const { t } = useTranslation();
    const { newPassword } = useUserService();

    useSiteMeta('web.newPassword.metaTitle', 'web.newPassword.metaDescription', { noindex: true });

    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    const [busy, setBusy] = useState(false);

    const validLink = !!uuid && UUID_RE.test(uuid);

    // Fetched up front rather than at submit time: the request is the moment the
    // error can appear, and waiting for a 38 kB chunk right then would delay the
    // only message the person is waiting for.
    useEffect(() => { void ensureErrorCodes(); }, []);

    const onSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy || !validLink) return;

        if (!PASSWORD_RE.test(password)) {
            setError(t('web.newPassword.weak'));
            return;
        }
        if (password !== confirm) {
            setError(t('web.newPassword.mismatch'));
            return;
        }

        setError(null);
        setBusy(true);
        const result = await newPassword({ Uuid: uuid, Password: password });
        setBusy(false);

        if (result.success) {
            setDone(true);
        } else {
            // Most often an expired or already-used token.
            setError(result.error ?? t('web.newPassword.failedFallback'));
        }
    };

    if (!validLink) {
        return (
            <div className="centered">
                <div className="authcard">
                    <div className="authcard__head">
                        <span className="authcard__icon" aria-hidden="true">❌</span>
                        <h1 className="authcard__title">{t('web.newPassword.invalidTitle')}</h1>
                        <p className="authcard__sub">{t('web.newPassword.invalidBody')}</p>
                    </div>
                    <Link className="btn btn--block" to="/">{t('web.auth.backToSite')}</Link>
                </div>
            </div>
        );
    }

    if (done) {
        return (
            <div className="centered">
                <div className="authcard">
                    <div className="authcard__head">
                        <span className="authcard__icon" aria-hidden="true">✅</span>
                        <h1 className="authcard__title">{t('web.newPassword.doneTitle')}</h1>
                        <p className="authcard__sub">{t('web.newPassword.doneBody')}</p>
                    </div>
                    <Link className="btn btn--block" to="/">{t('web.auth.backToSite')}</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="centered">
            <div className="authcard">
                <div className="authcard__head">
                    <h1 className="authcard__title">{t('web.newPassword.title')}</h1>
                    <p className="authcard__sub">{t('web.newPassword.sub')}</p>
                </div>

                {error ? <Notice kind="error">{error}</Notice> : null}

                <form className="authcard__form" onSubmit={onSubmit}>
                    <Field label={t('web.newPassword.password')} htmlFor="np-password">
                        <input
                            id="np-password" className="input" type="password" autoComplete="new-password"
                            required autoFocus value={password} disabled={busy} aria-describedby="np-rule"
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <span className="hint" id="np-rule">{t('web.newPassword.rule')}</span>
                    </Field>

                    <Field label={t('web.newPassword.confirm')} htmlFor="np-confirm">
                        <input
                            id="np-confirm" className="input" type="password" autoComplete="new-password"
                            required value={confirm} disabled={busy}
                            onChange={(e) => setConfirm(e.target.value)}
                        />
                    </Field>

                    <button className="btn btn--block" type="submit" disabled={busy || !password || !confirm}>
                        {busy ? t('web.newPassword.saving') : t('web.newPassword.submit')}
                    </button>
                </form>
            </div>
        </div>
    );
};
