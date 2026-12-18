import React from 'react';
import { useTranslation } from 'react-i18next';
import type { AnyPurpose } from '@library/legal/consentPurposes';
import type { ConsentState, ConsentStateName } from '@library/services/consentsService';
import type { QuestionKind, SignupStatus } from '@library/services/signupService';
import { Badge, formatDate } from '@/components/ui';

/**
 * Shared by the screens of "Upisi" (task 11): the i18n keys of the API's words, spelled out so the code scan sees
 * every one, and the two small badges. The consent TEXTS are never here: the API serves them.
 */
type Tone = 'success' | 'danger' | 'warning' | 'primary' | 'indigo' | 'neutral';

/** A purpose's full name (a list, a panel). */
export const PURPOSE_KEY: Record<AnyPurpose, string> = {
    notice: 'consents.purpose.notice', rules: 'consents.purpose.rules', photos_internal: 'consents.purpose.photos_internal',
    public_web: 'consents.purpose.public_web', social_media: 'consents.purpose.social_media', live_stream: 'consents.purpose.live_stream',
    recording_archive: 'consents.purpose.recording_archive', results_names: 'consents.purpose.results_names',
};
/** A purpose as a narrow column's title. */
export const PURPOSE_SHORT_KEY: Record<AnyPurpose, string> = {
    notice: 'consents.short.notice', rules: 'consents.short.rules', photos_internal: 'consents.short.photos_internal',
    public_web: 'consents.short.public_web', social_media: 'consents.short.social_media', live_stream: 'consents.short.live_stream',
    recording_archive: 'consents.short.recording_archive', results_names: 'consents.short.results_names',
};
export const purposeText = (t: (k: string) => string, p: string, short = false): string => {
    const key = (short ? PURPOSE_SHORT_KEY : PURPOSE_KEY)[p as AnyPurpose];
    return key ? t(key) : p;
};

export const SIGNUP_STATUS_KEY: Record<SignupStatus, string> = {
    open: 'signup.status.open', approved: 'signup.status.approved', refused: 'signup.status.refused', withdrawn: 'signup.status.withdrawn',
};
export const SIGNUP_STATUS_TONE: Record<SignupStatus, Tone> = { open: 'warning', approved: 'success', refused: 'danger', withdrawn: 'neutral' };
export const QUESTION_KIND_KEY: Record<QuestionKind, string> = { text: 'signup.kind.text', choice: 'signup.kind.choice', yesno: 'signup.kind.yesno' };
export const SIGNUP_RELATION_KEY: Record<string, string> = {
    mother: 'members.relation.mother', father: 'members.relation.father', legal_guardian: 'members.relation.legal_guardian',
    grandmother: 'members.relation.grandmother', grandfather: 'members.relation.grandfather', other: 'members.relation.other', self: 'members.relation.self',
};
export const STATE_KEY: Record<ConsentStateName, string> = { given: 'consents.state.given', refused: 'consents.state.refused', none: 'consents.state.none' };
export const STATE_TONE: Record<ConsentStateName, Tone> = { given: 'success', refused: 'danger', none: 'neutral' };

export const SignupStatusBadge: React.FC<{ status: SignupStatus; testid?: string }> = ({ status, testid }) => {
    const { t } = useTranslation('srv');
    return <span data-testid={testid} data-status={status}><Badge tone={SIGNUP_STATUS_TONE[status] ?? 'neutral'}>{t(SIGNUP_STATUS_KEY[status] ?? 'common.unknown')}</Badge></span>;
};

/** One cell of the overview: yes / no / nothing, the date in the title, "older text" marked. */
export const ConsentCell: React.FC<{ state: ConsentState | undefined; testid?: string }> = ({ state, testid }) => {
    const { t } = useTranslation('srv');
    const name: ConsentStateName = state?.State ?? 'none';
    const title = state && name !== 'none'
        ? `${formatDate(state.SignedAt)}${state.SignedByName ? ` · ${state.SignedByName}` : ''}${state.Outdated === 1 ? ` · ${t('consents.outdated')}` : ''}`
        : t('consents.state.noneLong');
    return (
        <span data-testid={testid} data-state={name} data-outdated={state?.Outdated === 1 ? '1' : '0'}>
            <Badge tone={STATE_TONE[name]} title={title}>{t(STATE_KEY[name])}{state?.Outdated === 1 ? ' *' : ''}</Badge>
        </span>
    );
};

/** The label in front of the texts while they are drafts ("Nacrt"). */
export const DraftMark: React.FC<{ draft: number | undefined }> = ({ draft }) => {
    const { t } = useTranslation('srv');
    return draft === 1 ? <Badge tone="warning" title={t('consents.draftHint')}>{t('consents.draft')}</Badge> : null;
};
