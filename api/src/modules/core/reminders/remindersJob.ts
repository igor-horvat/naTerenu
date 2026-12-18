/** The jobs worker's minute job that drains the reminder queue (reminders.service.ts). Its own file, so a spec can name it without loading the push SDK. */
export const REMINDERS_JOB = 'reminders';

/** What a fired reminder says when its writer left the text empty (hr 5, anything else en). */
export const reminderFallbackText = (langID: unknown): string =>
    Number(langID) === 5 ? 'Imate podsjetnik.' : 'You have a reminder.';

/** What an alert of a queued kind is called in the inbox (Notifications.Type): 'rsvp' (task 16) -> 'rsvp_reminder', the rest 'reminder'. */
export const reminderAlertType = (kind: unknown): 'reminder' | 'rsvp_reminder' => (String(kind) === 'rsvp' ? 'rsvp_reminder' : 'reminder');

/** The mail of a queued reminder on the 'email' channel (an adult without the app), per kind and language. */
export const reminderMailTexts = (kind: unknown, lang: 'hr' | 'en'): { subjectPrefix: string; button: string; footer: string; greeting: string } => {
    if (String(kind) === 'rsvp') {
        return lang === 'hr'
            ? { subjectPrefix: '', button: 'Odgovorite u rasporedu', greeting: 'Dolazite li?',
                footer: 'Ovu poruku dobivate jer za člana kluba još niste odgovorili dolazi li. S aplikacijom Na Terenu podsjetnik stiže na mobitel.' }
            : { subjectPrefix: '', button: 'Answer in the schedule', greeting: 'Coming?',
                footer: 'You get this mail because you have not yet said whether a member of the club is coming. With the Na Terenu app the reminder reaches your phone.' };
    }
    return lang === 'hr'
        ? { subjectPrefix: 'Podsjetnik: ', button: 'Otvorite Na Terenu', greeting: 'Podsjetnik', footer: 'Ovu poruku dobivate jer ste je zatražili u aplikaciji Na Terenu.' }
        : { subjectPrefix: 'Reminder: ', button: 'Open Na Terenu', greeting: 'Reminder', footer: 'You get this mail because you asked for it in the Na Terenu app.' };
};
