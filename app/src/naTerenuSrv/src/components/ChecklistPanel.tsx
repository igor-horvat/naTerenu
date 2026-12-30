import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ApiResponse } from '@library/types';
import type { ChecklistLine, ClubChecklist } from '@library/services/clubsService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, Notice, Panel, Spinner } from '@/components/ui';

/**
 * THE ONBOARDING CHECKLIST of a club (PLAN §3.1; task 07), for its board ("Pokretanje kluba", klub) and for our admin (the
 * club's page, admin): in components/ since task 75, because both builds draw it. The API works every line out from the club's data (ClubChecklistState); this only shows it:
 *   ✓ done · ○ to do now (with what is missing) · "comes with task N" for a line whose screens are not built yet
 * ● marks the lines the club needs before it may go active. GO ACTIVE is offered to whoever may press it (the
 * president; our admin) and only when the API says no ● line blocks; the API checks again (117025).
 */
interface Props {
    clubName: string;
    load: () => Promise<ApiResponse<ClubChecklist>>;
    /** The president's POST /clubs/:id/go-active, or our admin's status switch. */
    /** The proof from ActionButton's password prompt ('' when none was asked). */
    goActive: (reauthProof: string) => Promise<ApiResponse<unknown>>;
    /** Our admin's go-active is the status switch, behind the password (task 32); the president's own is not. */
    goActiveReauth?: boolean;
    onChanged?: () => void;
    reloadKey?: unknown;
    /**
     * Where the board looks at what parents will get (Članovi → Pozivnice; task 10): the "preview" line links there
     * while it is not done. Absent for our admin and for a treasurer, who have no such screen.
     */
    previewPath?: string;
}

// Spelled out, so the code scan sees every key.
const LINE_TITLE: Record<string, string> = {
    request: 'checklist.line.request', taxProfile: 'checklist.line.taxProfile', dpa: 'checklist.line.dpa', clubData: 'checklist.line.clubData',
    board: 'checklist.line.board', structure: 'checklist.line.structure', members: 'checklist.line.members', fees: 'checklist.line.fees',
    signupForm: 'checklist.line.signupForm', preview: 'checklist.line.preview', active: 'checklist.line.active',
};
const LINE_HINT: Record<string, string> = {
    request: 'checklist.hint.request', taxProfile: 'checklist.hint.taxProfile', dpa: 'checklist.hint.dpa', clubData: 'checklist.hint.clubData',
    board: 'checklist.hint.board', structure: 'checklist.hint.structure', members: 'checklist.hint.members', fees: 'checklist.hint.fees',
    signupForm: 'checklist.hint.signupForm', preview: 'checklist.hint.preview', active: 'checklist.hint.active',
};
const MISSING: Record<string, string> = {
    foundedYear: 'checklist.missing.foundedYear', address: 'checklist.missing.address', city: 'checklist.missing.city',
    bankAccount: 'checklist.missing.bankAccount', section: 'checklist.missing.section', contactEmail: 'checklist.missing.contactEmail',
    president: 'checklist.missing.president', safeguarding: 'checklist.missing.safeguarding',
    season: 'checklist.missing.season', group: 'checklist.missing.group',
};

export const ChecklistPanel: React.FC<Props> = ({ clubName, load, goActive, goActiveReauth, onChanged, reloadKey, previewPath }) => {
    const { t } = useTranslation('srv');
    const [data, setData] = useState<ClubChecklist | null>(null);
    const [error, setError] = useState<string | null>(null);

    const reload = useCallback(async () => {
        const r = await load();
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // `load` is recreated each render; the key says when to read again.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reloadKey]);
    useEffect(() => { void reload(); }, [reload]);

    const mark = (l: ChecklistLine) => (l.State === 'done' ? '✓' : l.State === 'later' ? '…' : '○');
    const missing = (l: ChecklistLine) => l.Missing.split(',').filter(Boolean).map((k) => (MISSING[k] ? t(MISSING[k]) : k)).join(', ');

    return (
        <Panel title={t('checklist.title')} hint={t('checklist.hint.panel')}>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {!data && !error ? <Spinner /> : null}
            {data ? (
                <>
                    <table className="table" data-testid="checklist">
                        <tbody>
                            {data.lines.map((l) => (
                                <tr key={l.Key} data-testid={`checklist-${l.Key}`} data-state={l.State}>
                                    <td style={{ width: 32, textAlign: 'center' }} aria-hidden="true">{mark(l)}</td>
                                    <td>
                                        <strong>{LINE_TITLE[l.Key] ? t(LINE_TITLE[l.Key]) : l.Key}</strong>
                                        {Number(l.Required) === 1 ? <span title={t('checklist.requiredHint')}> ●</span> : null}
                                        <div className="table__muted">{LINE_HINT[l.Key] ? t(LINE_HINT[l.Key]) : ''}</div>
                                        {l.State === 'todo' && l.Missing ? <div className="table__muted">{t('checklist.missingLabel')} {missing(l)}</div> : null}
                                        {l.Key === 'preview' && l.State === 'todo' ? (
                                            <div>
                                                {previewPath
                                                    ? <Link to={previewPath} data-testid="checklist-preview-link">{t('checklist.previewLink')}</Link>
                                                    : <span className="table__muted">{t('checklist.previewWhere')}</span>}
                                            </div>
                                        ) : null}
                                    </td>
                                    <td style={{ whiteSpace: 'nowrap' }}>
                                        {l.State === 'done' ? <Badge tone="success">{t('checklist.state.done')}</Badge>
                                            : l.State === 'later' ? <Badge tone="neutral">{t('menu.comesWithTask', { task: String(l.Task).padStart(2, '0') })}</Badge>
                                                : <Badge tone={Number(l.Required) === 1 ? 'warning' : 'neutral'}>{t('checklist.state.todo')}</Badge>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="panel__hint">{t('checklist.legend')}</p>
                    {data.Status === 'setup' ? (
                        <>
                            <Notice kind="info">{t('checklist.setupNote')}</Notice>
                            {Number(data.CanGoActive) !== 1 ? <Notice kind="warning">{t('checklist.blocked', { n: data.Blocking })}</Notice> : null}
                            {Number(data.MayGoActive) === 1 ? (
                                <div className="actionrow">
                                    <ActionButton
                                        label={t('checklist.goActive')}
                                        look="btn"
                                        disabled={Number(data.CanGoActive) !== 1}
                                        disabledReason={Number(data.CanGoActive) !== 1 ? t('checklist.blocked', { n: data.Blocking }) : undefined}
                                        confirm={{
                                            title: t('checklist.goActiveTitle', { club: clubName }),
                                            body: t('checklist.goActiveBody'),
                                            okLabel: t('checklist.goActive'),
                                        }}
                                        reauth={Boolean(goActiveReauth)}
                                        run={(_w, proof) => goActive(proof)}
                                        onDone={() => { void reload(); onChanged?.(); }}
                                    />
                                </div>
                            ) : <p className="panel__hint">{t('checklist.presidentOnly')}</p>}
                        </>
                    ) : null}
                    {data.Status === 'active' ? <Notice kind="success">{t('checklist.isActive')}</Notice> : null}
                    {data.Status === 'requested' ? <Notice kind="info">{t('checklist.isRequested')}</Notice> : null}
                </>
            ) : null}
        </Panel>
    );
};
