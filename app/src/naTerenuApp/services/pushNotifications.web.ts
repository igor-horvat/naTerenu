import type { RegisterPushTokenPayload } from '@library/services';

/**
 * The web build's stand-in for pushNotifications.ts (Metro picks `.web.ts` on the web):
 * no push in a browser in v1, so every function answers "none" and expo-notifications
 * never reaches the web bundle. Web push (as kenoLogic has it) is a later option.
 * Keep the exports equal to pushNotifications.ts.
 */

const STORAGE_KEY_LAST_TOKEN = 'last_push_token';

export const ANDROID_CHANNEL_ID = 'naterenualerts';

export type PushPermission = { status: 'granted' | 'denied' | 'undetermined'; canAskAgain: boolean };

export const pushAvailable = (): boolean => false;

export async function getPushPermission(): Promise<PushPermission | null> { return null; }

export async function requestPushPermission(): Promise<PushPermission | null> { return null; }

export async function ensurePermissions(): Promise<boolean> { return false; }

export async function getExpoPushTokenIfAvailable(): Promise<string | null> { return null; }

export async function buildRegisterPayload(token: string): Promise<RegisterPushTokenPayload> {
    return { PushToken: token, Platform: 'web' };
}

export async function setAppBadge(_count: number): Promise<void> { /* no badge on the web */ }

export function configureForegroundPush(_flags: () => { banner: boolean; sound: boolean }): void { /* nothing to show */ }

export function onPushReceived(_cb: () => void): () => void { return () => {}; }

export interface PushOpenData {
    /** The alert's type (club_role_added, guardian_invite, guardian_added, …: the API's Notifications.Type). */
    type?: string;
    /** What it is about: the club, the child's person, the member record (member_request_decided), the invitation (member_invite). */
    refID?: number | null;
    /** Task 18: a chat message's push carries its conversation. */
    conversationID?: number | null;
}

export function onPushOpened(_cb: (data: PushOpenData) => void): () => void { return () => {}; }

export const PUSH_TOKEN_STORAGE_KEY = STORAGE_KEY_LAST_TOKEN;
