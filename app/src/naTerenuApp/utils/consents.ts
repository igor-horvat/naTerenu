import i18n from 'i18next';
import type { AnyPurpose } from '@library/legal/consentPurposes';

/**
 * The words of consents the screens name themselves (task 11): a purpose's short name for a
 * list. THE TEXTS a person reads and signs are never here -- the API serves them with their
 * version (the library's signupService / consentsService).
 */
export const PURPOSE_KEY: Record<AnyPurpose, string> = {
    notice: 'app:consents.purpose.notice', rules: 'app:consents.purpose.rules', photos_internal: 'app:consents.purpose.photos_internal',
    public_web: 'app:consents.purpose.public_web', social_media: 'app:consents.purpose.social_media', live_stream: 'app:consents.purpose.live_stream',
    recording_archive: 'app:consents.purpose.recording_archive', results_names: 'app:consents.purpose.results_names',
};
export const SIGNUP_STATUS_KEY: Record<string, string> = {
    open: 'app:signup.status.open', approved: 'app:signup.status.approved', refused: 'app:signup.status.refused', withdrawn: 'app:signup.status.withdrawn',
};
/** The language the API's texts are asked in: the app's own. */
export const textLang = (): 'hr' | 'en' => (i18n.language?.toLowerCase().startsWith('en') ? 'en' : 'hr');
