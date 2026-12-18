// Common types used across all modules
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  errorCode?: string;
  message?: string;
  /**
   * The request got no answer from the API: no connection, a timeout, offline mode (task 17). It may or may not have
   * reached the server, so only a call that is safe to send again may be retried (attendance's queue is).
   */
  unreachable?: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface StorageConfig {
  namespace?: string;
}

/**
 * Which app this bundle is. Sent to the API so the version gate can compare the
 * build's version against that app's own `min_required_version_<app>` row in
 * AppConfig — the apps release on independent version lines, so one global floor
 * would lock the trailing ones out.
 */
export type AppName = 'naterenu' | 'srv' | 'web';

export interface ApiConfig {
  baseUrl: string;
  timeout?: number;
  headers?: Record<string, string>;
  /** Identifies this app to the API's per-app version gate. Omitted ⇒ the global floor applies. */
  appName?: AppName;
  /**
   * Offline mode. Asked before EVERY request; true refuses it without touching the
   * network and the caller gets `errors.offline`. The phone app passes one that
   * reads its offline-mode switch and lets the session calls through; the console
   * and the site pass nothing and are never offline.
   */
  shouldBlockRequest?: (method: string, endpoint: string) => boolean;
  /**
   * Called when the API answers 503 with the operator's maintenance message (DB 23).
   * The phone app shows a maintenance screen; the console and the site pass nothing.
   */
  onMaintenance?: (message: string) => void;
  /**
   * A request that changes something (POST / PUT / PATCH / DELETE, uploads) started (+1)
   * or has had its answer read (-1) (task 37, weAndMe's task 28). The phone app counts
   * them, so a restart into an over-the-air update waits for a save, a payment recorded,
   * a message or an upload in flight; the console and the site pass nothing.
   */
  onWriteChange?: (delta: 1 | -1) => void;
  /**
   * A 401 to a call that carried a token (task 43, weAndMe's task 45): `code` is the API's 4001 / 4002, `token` the
   * one the call was sent with (not the current one: it may have changed while the call was out). The phone app
   * passes AuthProvider's `reportUnauthorized`, which ends the session if that token is still the stored login; the
   * console and the site pass nothing.
   */
  onUnauthorized?: (code: string | undefined, token: string) => void;
}

export interface ErrorContext {
  module: string;
  action: string;
  timestamp: number;
  userId?: string;
  metadata?: Record<string, any>;
}

