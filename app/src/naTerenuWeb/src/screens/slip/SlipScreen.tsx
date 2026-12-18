import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatEur, periodLabel } from '@library/services/feesService';
import { slipPublicPdfPath, slipPublicPngPath, slipViewBox, useSlipsService, type SlipCopy, type SlipState, type SlipView } from '@library/services/slipsService';
import { config } from '@/environment';
import { ensureErrorCodes } from '@/i18n';
import { useSiteMeta } from '@/components/SiteMeta';
import { Notice } from '@/components/ui';

// /u/<token>: THE SLIP BY LINK, WITH NO ACCOUNT (PLAN §1.5, §4.4 steps 6-7; task 13) -- "the same page" as "Plati" in the
// app, for the parent who only reads mail: the amount, the due day, THE BARCODE LARGE (the API draws it: one SVG path),
// the copy buttons (exactly what the barcode carries), the PDF and the barcode's picture. The token is random per charge
// and payer; once the charge is PAID, CANCELLED, WRITTEN OFF or REPLACED the link is dead and the page says so (the API
// then sends the state and the club's name, nothing else). An unknown token is "not found". noindex here, in
// vite.config.ts (TOKEN_PATHS, robots.txt) and in public/.htaccess; the tab's title names nobody.
const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State =
    | { kind: 'loading' }
    | { kind: 'notFound' }
    | { kind: 'failed'; message: string }
    | { kind: 'ok'; view: SlipView };

/** The words of a dead link's state (spelled out so the code scan sees every key). */
const DEAD_KEY: Record<Exclude<SlipState, 'open'>, { title: string; body: string; icon: string }> = {
    paid: { title: 'web.slip.state.paid.title', body: 'web.slip.state.paid.body', icon: '✅' },
    cancelled: { title: 'web.slip.state.cancelled.title', body: 'web.slip.state.cancelled.body', icon: '🚫' },
    replaced: { title: 'web.slip.state.replaced.title', body: 'web.slip.state.replaced.body', icon: '🔁' },
    written_off: { title: 'web.slip.state.written_off.title', body: 'web.slip.state.written_off.body', icon: '✅' },
    unavailable: { title: 'web.slip.state.unavailable.title', body: 'web.slip.state.unavailable.body', icon: '⏸️' },
    noAccount: { title: 'web.slip.state.noAccount.title', body: 'web.slip.state.noAccount.body', icon: '🏦' },
    none: { title: 'web.slip.state.none.title', body: 'web.slip.state.none.body', icon: '🧾' },
};

const dayText = (iso: string | undefined, lang: string): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
    if (!m) return '';
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)).toLocaleDateString(lang === 'en' ? 'en-GB' : 'hr-HR', { day: 'numeric', month: 'long', year: 'numeric' });
};

export const SlipScreen: React.FC = () => {
    const { t, i18n } = useTranslation();
    const token = (useParams().token ?? '').toLowerCase();
    const svc = useSlipsService();
    const [state, setState] = useState<State>({ kind: 'loading' });

    useSiteMeta('web.slip.metaTitle', 'web.slip.metaDescription', { noindex: true });
    // The token is in this page's address: no request from here may carry it to anyone as a Referer.
    useEffect(() => {
        const meta = document.createElement('meta');
        meta.name = 'referrer';
        meta.content = 'no-referrer';
        document.head.appendChild(meta);
        return () => { meta.remove(); };
    }, []);

    useEffect(() => {
        let alive = true;
        if (!TOKEN_RE.test(token)) { setState({ kind: 'notFound' }); return undefined; }
        setState({ kind: 'loading' });
        void (async () => {
            await ensureErrorCodes();
            const r = await svc.publicGet(token);
            if (!alive) return;
            if (r.success && r.data?.slip) setState({ kind: 'ok', view: r.data });
            else if (String(r.errorCode ?? '') === '117625') setState({ kind: 'notFound' });
            else setState({ kind: 'failed', message: r.error ?? t('web.slip.failed') });
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    if (state.kind === 'loading') {
        return <div className="slip" data-testid="slip-loading"><div className="spinner" role="status" aria-label={t('web.slip.loading')} /></div>;
    }
    if (state.kind === 'notFound') {
        return (
            <div className="soon" data-testid="slip-not-found">
                <span className="soon__icon" aria-hidden="true">🧾</span>
                <h1 className="soon__title">{t('web.slip.notFoundTitle')}</h1>
                <p className="soon__body">{t('web.slip.notFoundBody')}</p>
                <Link className="btn btn--ghost" to="/">{t('web.auth.backToSite')}</Link>
            </div>
        );
    }
    if (state.kind === 'failed') {
        return <div className="slip" data-testid="slip-failed"><Notice kind="error">{state.message}</Notice></div>;
    }

    const { slip, copy, barcode } = state.view;
    const lang = i18n.language === 'en' ? 'en' : 'hr';
    if (slip.State !== 'open' || !copy || !barcode) {
        const words = DEAD_KEY[slip.State === 'open' ? 'none' : slip.State] ?? DEAD_KEY.none;
        return (
            <div className="soon" data-testid={`slip-state-${slip.State}`}>
                <span className="soon__icon" aria-hidden="true">{words.icon}</span>
                <h1 className="soon__title">{t(words.title)}</h1>
                <p className="soon__body">{t(words.body, { club: slip.ClubName })}</p>
                <Link className="btn btn--ghost" to="/">{t('web.auth.backToSite')}</Link>
            </div>
        );
    }

    const pdfHref = `${config.api.baseUrl}${slipPublicPdfPath(token, lang)}`;
    const pngHref = `${config.api.baseUrl}${slipPublicPngPath(token)}`;
    const what = slip.Kind === 'opening' ? t('web.slip.opening') : `${slip.PlanName ?? ''} · ${periodLabel(slip.Period ?? '')}`;
    const paid = (slip.PaidCents ?? 0) > 0;

    return (
        <article className="slip" data-testid="slip-page">
            <header className="slip__head">
                <p className="slip__club" data-testid="slip-club">{slip.ClubName}</p>
                <h1 className="slip__title">{t('web.slip.heading')}</h1>
                <p className="slip__what" data-testid="slip-what">{what} · {slip.Member}</p>
            </header>

            <section className="slip__amount">
                <div>
                    <span className="slip__label">{t('web.slip.toPay')}</span>
                    <strong className="slip__sum" data-testid="slip-amount">{formatEur(slip.OpenCents, lang)}</strong>
                    {paid ? <span className="slip__note">{t('web.slip.paidSoFar', { paid: formatEur(slip.PaidCents, lang) })}</span> : null}
                </div>
                {slip.DueDate ? (
                    <div className="slip__due">
                        <span className="slip__label">{t('web.slip.due')}</span>
                        <strong data-testid="slip-due">{dayText(slip.DueDate, lang)}</strong>
                    </div>
                ) : null}
            </section>

            <section className="slip__barcode" aria-label={t('web.slip.barcodeLabel')}>
                <svg className="slip__svg" viewBox={slipViewBox(barcode)} preserveAspectRatio="xMidYMid meet" role="img"
                    aria-label={t('web.slip.barcodeLabel')} data-testid="slip-barcode" shapeRendering="crispEdges">
                    <rect x={-50} y={-50} width={barcode.Cols + 100} height={barcode.Rows * barcode.RowModules + 100} fill="#ffffff" />
                    <path d={barcode.Path} fill="#000000" />
                </svg>
                <p className="slip__hint">{t('web.slip.scanHint')}</p>
            </section>

            <section className="slip__copy" data-testid="slip-copy">
                <h2 className="slip__h2">{t('web.slip.copyTitle')}</h2>
                <CopyRow label={t('web.slip.recipient')} value={copy.Recipient} testid="slip-copy-recipient" />
                <CopyRow label={t('web.slip.iban')} value={copy.Iban} shown={copy.Iban.replace(/(.{4})/g, '$1 ').trim()} testid="slip-copy-iban" />
                <CopyRow label={t('web.slip.reference')} value={copy.ModelReference} testid="slip-copy-reference" />
                <CopyRow label={t('web.slip.amount')} value={copy.Amount} shown={`${copy.Amount} €`} testid="slip-copy-amount" />
                <CopyRow label={t('web.slip.description')} value={copy.Description} testid="slip-copy-description" />
                <p className="slip__purpose">{t('web.slip.purpose', { code: slip.Purpose ?? 'OTHR' })}</p>
            </section>

            <section className="slip__files">
                <a className="btn" href={pdfHref} data-testid="slip-pdf" rel="nofollow noopener">{t('web.slip.pdf')}</a>
                <ShareButton pngHref={pngHref} name={copyName(copy)} />
            </section>

            <p className="slip__footer">{t('web.slip.footer', { club: slip.ClubName })}</p>
        </article>
    );
};

const copyName = (c: SlipCopy): string => `uplatnica-${c.Reference.replace(/[^0-9-]/g, '')}.png`;

/** One value with its "Kopiraj" button; the button says "Kopirano" for two seconds. */
const CopyRow: React.FC<{ label: string; value: string; shown?: string; testid: string }> = ({ label, value, shown, testid }) => {
    const { t } = useTranslation();
    const [done, setDone] = useState(false);
    const copyIt = async () => {
        try {
            await navigator.clipboard.writeText(value);
        } catch {
            // An old browser or a refused permission: select the text instead, the user copies it by hand.
            const el = document.querySelector(`[data-testid="${testid}-value"]`);
            if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r); }
            return;
        }
        setDone(true);
        window.setTimeout(() => setDone(false), 2000);
    };
    return (
        <div className="slip__row">
            <span className="slip__label">{label}</span>
            <span className="slip__value" data-testid={`${testid}-value`}>{shown ?? value}</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void copyIt()} data-testid={testid}>
                {done ? t('web.slip.copied') : t('web.slip.copy')}
            </button>
        </div>
    );
};

/**
 * "Podijeli": the barcode's picture to another app (some banking apps read a slip from a picture -- which ones is not
 * researched, PLAN §4.4 step 5) through the browser's share sheet; where the browser cannot share a file, the picture is
 * a download.
 */
const ShareButton: React.FC<{ pngHref: string; name: string }> = ({ pngHref, name }) => {
    const { t } = useTranslation();
    const [canShare, setCanShare] = useState(false);
    useEffect(() => {
        try {
            const probe = new File([new Uint8Array(1)], 'x.png', { type: 'image/png' });
            setCanShare(typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }));
        } catch { setCanShare(false); }
    }, []);
    if (!canShare) {
        return <a className="btn btn--ghost" href={pngHref} download={name} data-testid="slip-png" rel="nofollow noopener">{t('web.slip.png')}</a>;
    }
    const share = async () => {
        try {
            const blob = await (await fetch(pngHref)).blob();
            await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title: t('web.slip.heading') });
        } catch {
            // the person closed the share sheet: nothing to do
        }
    };
    return <button type="button" className="btn btn--ghost" onClick={() => void share()} data-testid="slip-share">{t('web.slip.share')}</button>;
};
