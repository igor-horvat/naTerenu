import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useInvitesService, type InvitePublic } from '@library/services/invitesService';
import { dateLocale, ensureErrorCodes } from '@/i18n';
import { useSiteMeta } from '@/components/SiteMeta';
import { Field, Notice, formatDay } from '@/components/ui';
import { OpenAppButton, OpenInBrowserButton, StoreButtons } from '@/components/AppButtons';
import { PASSWORD_RE, UUID_RE } from '@/utils/password';

// Target of an invitation: /invite/<token>, mailed by the API (PLAN §1.5, §3.1 step 5, §3.2;
// api/src/modules/core/clubs/invites.controller.ts). ONE LINK SHAPE, four kinds:
//   club_role    a role in a club (president, treasurer, secretary, coach, team manager): the
//                page shows the club and the role, and a coach's or team manager's groups.
//   guardian     to be a child's guardian or helper: who invites, for which child or children
//                (first names only), and as what (mama, tata, baka ... ; guardian or helper).
//   own_account  a child's own account, from 16.
//   member       a CLUB tied a member record to this address (task 10, PLAN §3.2): "Klub NK
//                Primjer vas je povezao s članom Luka H." (the member comes in `Children`), or,
//                with Relation 'self', "... s vašim članskim kartonom" (an adult member, a
//                child's own account from 16). A guardian's sign-up says mama / tata / skrbnik:
//                the club's word when it is one of the three, else a required choice here.
//
// Read with NO session (GET /invites/:token, public and throttled). Then:
//   - no account for the address -> name, password and the two consents HERE; the link proves
//     the address, so the API creates the account VERIFIED and attaches the role or the links in
//     one go (POST /invites/:token/signup). Then the store links, "open the app" and "open in
//     the browser" (the app's web build, PLAN §2.4).
//   - the address has an account -> sign in in the app with that address and accept there
//     (nothing attaches unasked, and only on a verified e-mail, never by phone).
//   - unknown, expired, revoked or used (all the same 117101) -> "ask for a new one".
//   - the club is closed or paused (Blocked, 117003 / 117004) -> it can't be used now.
// A token page: noindex, and the title never names the club, a child or a person (PLAN §2.6).

/** "This invitation is no good": unknown, used, revoked or expired. */
const GONE = '117101';
/** The address already has an account: sign in and accept. */
const HAS_ACCOUNT = '117102';
/** The club is closed (117003) or paused (117004). */
const BLOCKED = ['117003', '117004'];

type State =
    | { kind: 'checking' }
    | { kind: 'invalid' }
    | { kind: 'gone' }
    | { kind: 'closed' }
    | { kind: 'failed'; message: string; code?: string }
    | { kind: 'ok'; invite: InvitePublic }
    | { kind: 'done'; invite: InvitePublic; email: string };

// The keys are spelled out (not built from the value) so bin/CheckI18nCodeKeys.sh sees them.
const ROLE_KEYS: Record<string, string> = {
    president: 'web.invite.role.president',
    treasurer: 'web.invite.role.treasurer',
    secretary: 'web.invite.role.secretary',
    coach: 'web.invite.role.coach',
    team_manager: 'web.invite.role.team_manager',
};
const RELATION_KEYS: Record<string, string> = {
    mother: 'web.invite.relation.mother',
    father: 'web.invite.relation.father',
    legal_guardian: 'web.invite.relation.legal_guardian',
    grandmother: 'web.invite.relation.grandmother',
    grandfather: 'web.invite.relation.grandfather',
    other: 'web.invite.relation.other',
};
const LEVEL_KEYS: Record<string, string> = {
    full: 'web.invite.level.full',
    helper: 'web.invite.level.helper',
};
/** What a claimer may say they are (Kind member): the claim gives a guardian's level. */
const CLAIM_RELATIONS = ['mother', 'father', 'legal_guardian'] as const;
type ClaimRelation = typeof CLAIM_RELATIONS[number];
const isClaimRelation = (r: string | null | undefined): r is ClaimRelation => (CLAIM_RELATIONS as readonly string[]).includes(r ?? '');
const CLAIM_RELATION_KEYS: Record<ClaimRelation, string> = {
    mother: 'web.invite.relation.mother',
    father: 'web.invite.relation.father',
    legal_guardian: 'web.invite.relation.legal_guardian',
};
const DONE_KEYS: Record<InvitePublic['Kind'], string> = {
    club_role: 'web.invite.doneBody.club_role',
    member: 'web.invite.doneBody.member',
    guardian: 'web.invite.doneBody.guardian',
    own_account: 'web.invite.doneBody.own_account',
};

export const InviteScreen: React.FC = () => {
    const { token } = useParams<{ token: string }>();
    const { t } = useTranslation();
    const invites = useInvitesService();

    useSiteMeta('web.invite.metaTitle', 'web.invite.metaDescription', { noindex: true });

    const [state, setState] = useState<State>({ kind: 'checking' });

    // React 19 dev mode mounts effects twice; one read is enough (and it is throttled).
    const startedRef = useRef(false);

    useEffect(() => {
        if (startedRef.current) return;
        startedRef.current = true;

        if (!token || !UUID_RE.test(token)) {
            setState({ kind: 'invalid' });
            return;
        }

        // ApiClientProvider reads `errorcode.NNNNNN` out of i18n to turn a numeric failure
        // into a sentence, and this site loads that section on demand.
        void ensureErrorCodes()
            .then(() => invites.read(token))
            .then((result) => {
                if (result.success && result.data) {
                    setState(Number(result.data.Blocked) === 1 ? { kind: 'closed' } : { kind: 'ok', invite: result.data });
                } else if (result.errorCode === GONE) {
                    setState({ kind: 'gone' });
                } else if (BLOCKED.includes(result.errorCode ?? '')) {
                    setState({ kind: 'closed' });
                } else {
                    setState({ kind: 'failed', message: result.error ?? t('web.invite.failedFallback'), code: result.errorCode });
                }
            });
        // `invites` is a fresh object each render; the startedRef guard keeps this to one call.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    const backToSite = <Link className="btn btn--block btn--ghost" to="/">{t('web.auth.backToSite')}</Link>;

    const message = (icon: string, title: string, body: string, foot?: React.ReactNode) => (
        <>
            <div className="authcard__head">
                <span className="authcard__icon" aria-hidden="true">{icon}</span>
                <h1 className="authcard__title">{title}</h1>
                <p className="authcard__sub">{body}</p>
            </div>
            {foot}
            {backToSite}
        </>
    );

    return (
        <div className="centered">
            <div className="authcard authcard--wide" data-testid={`invite-${state.kind}`}>
                {state.kind === 'checking' ? (
                    <div className="authcard__head">
                        <div className="spinner" role="status" aria-label={t('web.invite.checking')} />
                        <h1 className="authcard__title">{t('web.invite.checking')}</h1>
                    </div>
                ) : null}

                {state.kind === 'invalid' ? message('❌', t('web.invite.invalidTitle'), t('web.invite.invalidBody')) : null}
                {state.kind === 'gone' ? message('⌛', t('web.invite.goneTitle'), t('web.invite.goneBody')) : null}
                {state.kind === 'closed' ? message('🔒', t('web.invite.closedTitle'), t('web.invite.closedBody')) : null}
                {state.kind === 'failed' ? message('❌', t('web.invite.failedTitle'), state.message,
                    state.code ? <div className="authcard__foot">{t('web.auth.code')}: {state.code}</div> : null) : null}

                {state.kind === 'ok' || state.kind === 'done' ? <InviteFacts invite={state.invite} /> : null}

                {state.kind === 'ok' ? (
                    <InviteNext
                        token={token ?? ''}
                        invite={state.invite}
                        signUp={invites.signUp}
                        onDone={(email) => setState({ kind: 'done', invite: state.invite, email })}
                        onGone={() => setState({ kind: 'gone' })}
                        onClosed={() => setState({ kind: 'closed' })}
                        onHasAccount={() => setState({ kind: 'ok', invite: { ...state.invite, EmailHasAccount: 1 } })}
                    />
                ) : null}

                {state.kind === 'done' ? (
                    <>
                        <div className="authcard__head" data-testid="invite-ready">
                            <span className="authcard__icon" aria-hidden="true">✅</span>
                            <h2 className="authcard__title">{t('web.invite.doneTitle')}</h2>
                            <p className="authcard__sub">{t('web.invite.doneLogin', { email: state.email })}{' '}
                                {state.invite.Kind === 'member' && state.invite.Relation === 'self'
                                    ? t('web.invite.doneBody.memberSelf')
                                    : t(DONE_KEYS[state.invite.Kind] ?? 'web.invite.doneBody.club_role')}
                            </p>
                        </div>
                        <StoreButtons />
                        <OpenAppButton />
                        <OpenInBrowserButton />
                    </>
                ) : null}
            </div>
        </div>
    );
};

/**
 * What the invitation is, before anything is asked. A club role: the club and the role. A
 * guardian link: who invites, for which child or children, and as what. An own account: for whom.
 * A club's member record (task 10): the club, the member as 'Luka H.', and what the club's record
 * says the address is, when it says mama, tata or skrbnik.
 * Facts as a list rather than one sentence: Croatian would need the names and the role declined.
 */
const InviteFacts: React.FC<{ invite: InvitePublic }> = ({ invite }) => {
    const { t } = useTranslation();
    const inviter = invite.InviterFirstName ?? '';
    const children = invite.Children ?? '';
    const club = [invite.ClubName, invite.ClubCity].filter(Boolean).join(', ');

    const head = (icon: string, title: string, sub: string) => (
        <div className="authcard__head">
            <span className="authcard__icon" aria-hidden="true">{icon}</span>
            <h1 className="authcard__title" data-testid="invite-title">{title}</h1>
            <p className="authcard__sub">{sub}</p>
        </div>
    );
    const row = (testId: string, label: string, value: string | null | undefined) => (value
        ? <><dt>{label}</dt><dd data-testid={testId}>{value}</dd></>
        : null);
    const common = (
        <>
            {row('invite-from', t('web.invite.facts.from'), inviter)}
            {row('invite-email', t('web.invite.facts.email'), invite.Email)}
            {row('invite-expires', t('web.invite.facts.expires'), formatDay(invite.ExpiresAt, dateLocale()))}
        </>
    );

    if (invite.Kind === 'club_role') {
        return (
            <>
                {head('🏟️', invite.ClubName ?? t('web.invite.clubRole.title'), t('web.invite.clubRole.sub'))}
                <dl className="facts" data-testid="invite-facts-club_role">
                    {row('invite-club', t('web.invite.facts.club'), club)}
                    {row('invite-role', t('web.invite.facts.role'), t(ROLE_KEYS[invite.Role ?? ''] ?? 'web.invite.role.other'))}
                    {row('invite-groups', t('web.invite.facts.groups'), invite.GroupNames)}
                    {common}
                </dl>
            </>
        );
    }

    if (invite.Kind === 'member') {
        const self = invite.Relation === 'self';
        const names = { club: invite.ClubName ?? '', member: children };
        return (
            <>
                {head('🤝', t(self ? 'web.invite.member.titleSelf' : 'web.invite.member.title', names),
                    t(self ? 'web.invite.member.subSelf' : 'web.invite.member.sub'))}
                <dl className="facts" data-testid="invite-facts-member">
                    {row('invite-club', t('web.invite.facts.club'), club)}
                    {row('invite-children', t(self ? 'web.invite.facts.record' : 'web.invite.facts.member'), children)}
                    {!self && isClaimRelation(invite.Relation)
                        ? row('invite-relation', t('web.invite.facts.relation'), t(CLAIM_RELATION_KEYS[invite.Relation]))
                        : null}
                    {common}
                </dl>
            </>
        );
    }

    if (invite.Kind === 'own_account') {
        return (
            <>
                {head('🙋', t('web.invite.ownAccount.title'), t('web.invite.ownAccount.sub'))}
                <dl className="facts" data-testid="invite-facts-own_account">
                    {row('invite-children', t('web.invite.facts.forWhom'), children)}
                    {common}
                </dl>
            </>
        );
    }

    return (
        <>
            {head('👨‍👩‍👧', t('web.invite.guardian.title'),
                t(invite.Level === 'helper' ? 'web.invite.guardian.subHelper' : 'web.invite.guardian.subFull'))}
            <dl className="facts" data-testid="invite-facts-guardian">
                {row('invite-children', t('web.invite.facts.children'), children)}
                {row('invite-relation', t('web.invite.facts.relation'), t(RELATION_KEYS[invite.Relation ?? ''] ?? 'web.invite.relation.other'))}
                {row('invite-level', t('web.invite.facts.level'), t(LEVEL_KEYS[invite.Level ?? ''] ?? 'web.invite.level.helper'))}
                {common}
            </dl>
        </>
    );
};

interface InviteNextProps {
    token: string;
    invite: InvitePublic;
    signUp: ReturnType<typeof useInvitesService>['signUp'];
    onDone: (email: string) => void;
    onGone: () => void;
    onClosed: () => void;
    onHasAccount: () => void;
}

/** What the invited person does next: create the account here, or sign in in the app. */
const InviteNext: React.FC<InviteNextProps> = ({ token, invite, signUp, onDone, onGone, onClosed, onHasAccount }) => {
    const { t, i18n } = useTranslation();

    const [name, setName] = useState('');
    const [surname, setSurname] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [acceptPrivacy, setAcceptPrivacy] = useState(false);
    const [acceptTerms, setAcceptTerms] = useState(false);
    // A club's invitation to a child's record (Kind member, not 'self'): the new account says it is
    // the child's mama, tata or skrbnik. The club's word stands when it is one of the three;
    // otherwise ("other") the person must choose (the API answers 117547 without it).
    const claims = invite.Kind === 'member' && invite.Relation !== 'self';
    const clubSays = isClaimRelation(invite.Relation) ? invite.Relation : null;
    const [iAm, setIAm] = useState<ClaimRelation | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    // The address has an account already: sign in with it and accept in the app (the app opens
    // this link signed in: POST /invites/:token/accept). Nothing attaches unasked.
    if (Number(invite.EmailHasAccount) === 1) {
        return (
            <>
                <div className="authcard__head" data-testid="invite-has-account">
                    <h2 className="authcard__title">{t('web.invite.hasAccountTitle')}</h2>
                    <p className="authcard__sub">{t('web.invite.hasAccountBody', { email: invite.Email })}</p>
                </div>
                <OpenAppButton path={`invite/${token}`} />
                <OpenInBrowserButton />
                <StoreButtons />
            </>
        );
    }

    const onSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy) return;

        if (!PASSWORD_RE.test(password)) { setError(t('web.invite.signUp.weak')); return; }
        if (password !== confirm) { setError(t('web.invite.signUp.mismatch')); return; }
        if (!acceptPrivacy || !acceptTerms) { setError(t('web.invite.signUp.consentMissing')); return; }
        const relation = claims ? clubSays ?? iAm : null;
        if (claims && !relation) { setError(t('web.invite.signUp.relationMissing')); return; }

        setError(null);
        setBusy(true);
        const result = await signUp(token, {
            Name: name.trim(),
            Surname: surname.trim() || undefined,
            Password: password,
            AcceptPrivacy: true,
            AcceptTerms: true,
            // The account's language: the one this page is in (mails in hr and en only).
            Locale: i18n.language === 'en' ? 'en' : 'hr',
            AppName: 'web',
            ...(relation ? { Relation: relation } : {}),
        });
        setBusy(false);

        if (result.success && result.data) {
            onDone(result.data.Email);
        } else if (result.errorCode === GONE) {
            onGone();
        } else if (BLOCKED.includes(result.errorCode ?? '')) {
            onClosed();
        } else if (result.errorCode === HAS_ACCOUNT) {
            onHasAccount();
        } else {
            setError(result.error ?? t('web.invite.failedFallback'));
        }
    };

    return (
        <>
            <div className="authcard__head">
                <h2 className="authcard__title">{t('web.invite.signUp.title')}</h2>
                <p className="authcard__sub">{t('web.invite.signUp.sub', { email: invite.Email })}</p>
            </div>

            {error ? <Notice kind="error">{error}</Notice> : null}

            <form className="authcard__form" onSubmit={onSubmit} data-testid="invite-form">
                <Field label={t('web.invite.signUp.name')} htmlFor="inv-name">
                    <input
                        id="inv-name" className="input" type="text" autoComplete="given-name" maxLength={50}
                        required autoFocus value={name} disabled={busy}
                        onChange={(e) => setName(e.target.value)}
                    />
                </Field>
                <Field label={t('web.invite.signUp.surname')} htmlFor="inv-surname">
                    <input
                        id="inv-surname" className="input" type="text" autoComplete="family-name" maxLength={50}
                        value={surname} disabled={busy}
                        onChange={(e) => setSurname(e.target.value)}
                    />
                </Field>
                {/* The address is fixed by the invitation; a hidden username field lets a
                    password manager save the pair under it. */}
                <input type="email" autoComplete="username" value={invite.Email} readOnly hidden />
                <Field label={t('web.invite.signUp.password')} htmlFor="inv-password">
                    <input
                        id="inv-password" className="input" type="password" autoComplete="new-password"
                        required value={password} disabled={busy} aria-describedby="inv-rule"
                        onChange={(e) => setPassword(e.target.value)}
                    />
                    <span className="hint" id="inv-rule">{t('web.invite.signUp.rule')}</span>
                </Field>
                <Field label={t('web.invite.signUp.confirm')} htmlFor="inv-confirm">
                    <input
                        id="inv-confirm" className="input" type="password" autoComplete="new-password"
                        required value={confirm} disabled={busy}
                        onChange={(e) => setConfirm(e.target.value)}
                    />
                </Field>

                {claims && !clubSays ? (
                    <fieldset className="choice" data-testid="invite-relation-choice">
                        <legend className="field__label">{t('web.invite.signUp.iAm')}</legend>
                        {CLAIM_RELATIONS.map((r) => (
                            <label className="check" key={r}>
                                <input
                                    id={`inv-rel-${r}`} type="radio" name="inv-relation" value={r} required
                                    checked={iAm === r} disabled={busy} onChange={() => setIAm(r)}
                                />
                                <span>{t(CLAIM_RELATION_KEYS[r])}</span>
                            </label>
                        ))}
                    </fieldset>
                ) : null}

                {/* The two consents, as at sign-up in the app; the API records the versions
                    published now (LEGAL_VERSIONS). The texts open in a new tab so the half-filled
                    form is not lost. */}
                <label className="check">
                    <input id="inv-privacy" type="checkbox" checked={acceptPrivacy} disabled={busy} onChange={(e) => setAcceptPrivacy(e.target.checked)} />
                    <span>
                        {t('web.invite.signUp.accept')}{' '}
                        <a href="/privacy" target="_blank" rel="noopener">{t('web.invite.signUp.privacyLink')}</a>
                    </span>
                </label>
                <label className="check">
                    <input id="inv-terms" type="checkbox" checked={acceptTerms} disabled={busy} onChange={(e) => setAcceptTerms(e.target.checked)} />
                    <span>
                        {t('web.invite.signUp.accept')}{' '}
                        <a href="/terms" target="_blank" rel="noopener">{t('web.invite.signUp.termsLink')}</a>
                    </span>
                </label>

                <button className="btn btn--block" type="submit" disabled={busy || !name.trim() || !password || !confirm || (claims && !clubSays && !iAm)}>
                    {busy ? t('web.invite.signUp.saving') : t('web.invite.signUp.submit')}
                </button>
            </form>
        </>
    );
};
