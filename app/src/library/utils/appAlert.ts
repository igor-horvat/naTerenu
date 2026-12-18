import { Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

/**
 * `Alert.alert` that works in a browser too (ported from naRedu by way of mojaRunda).
 *
 * react-native-web leaves `Alert.alert` empty: in the web app a failed sign-in, a
 * "check your e-mail" or a "Delete?" question simply never appeared. On a phone this
 * IS `Alert.alert` (the system dialog). On the web it queues the same title, message
 * and buttons for the app's own dialog, `components/AppDialogHost`, which the app
 * mounts once at its root. Same signature, so a call site changes only its name.
 *
 * With no host mounted (a screen rendered outside the app), the browser's own
 * `alert` / `confirm` stand in, so a message is never lost.
 *
 * Phone app and web app only: it imports react-native, so naTerenuSrv must never
 * deep-import it (app/CLAUDE.md, "The console").
 */

export interface AppDialogRequest {
    id: number;
    title: string;
    message?: string;
    /** Never empty: no buttons means one "OK" (the host labels it). */
    buttons: AlertButton[];
}

type Listener = (queue: AppDialogRequest[]) => void;

let queue: AppDialogRequest[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

const emit = () => listeners.forEach((l) => l(queue));

/** The browser's own dialogs, for a web page with no AppDialogHost mounted. */
function browserFallback(title: string, message: string | undefined, buttons: AlertButton[]): void {
    const g = globalThis as { alert?: (m: string) => void; confirm?: (m: string) => boolean };
    const text = message ? `${title}\n\n${message}` : title;
    const cancel = buttons.find((b) => b.style === 'cancel');
    const actions = buttons.filter((b) => b !== cancel);
    if (buttons.length <= 1 || !g.confirm) {
        g.alert?.(text);
        buttons[0]?.onPress?.();
        return;
    }
    // OK runs the first non-cancel button; anything finer needs the host.
    if (g.confirm(text)) actions[0]?.onPress?.();
    else cancel?.onPress?.();
}

export function appAlert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions): void {
    if (Platform.OS !== 'web') {
        Alert.alert(title, message, buttons, options);
        return;
    }
    const list = buttons && buttons.length > 0 ? buttons : [{ text: '' }];
    if (listeners.size === 0) {
        browserFallback(title, message, list);
        return;
    }
    queue = [...queue, { id: nextId++, title, message, buttons: list }];
    emit();
}

/** The host's subscription: called at once with the current queue, then on every change. */
export function subscribeAppDialogs(listener: Listener): () => void {
    listeners.add(listener);
    listener(queue);
    return () => { listeners.delete(listener); };
}

/** Take a dialog off the queue (the host, when one of its buttons is pressed). */
export function closeAppDialog(id: number): void {
    queue = queue.filter((d) => d.id !== id);
    emit();
}
