// AUTH-GOOGLE — bridge to the in-app iOS plugin (ios/App/App/NativeAuthPlugin.swift).
//
// Three things a WKWebView cannot do by itself:
//  - openAuthSession: Google refuses OAuth inside an embedded WebView
//    (`disallowed_useragent`), so the provider page opens in the system
//    browser sheet (ASWebAuthenticationSession, shares Safari's Google login).
//  - signInWithApple: the native Apple sheet (Face ID).
//  - savePassword: iOS never offers "Save password?" for a form in a WKWebView;
//    the app has to ask. The password goes to the iOS password manager only —
//    Climbritz never stores it.
//
// iOS only for now. Android has no implementation: callers must check
// `getNativePlatform()` first.

import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeAuthPlugin {
  openAuthSession(options: { url: string; callbackScheme: string }): Promise<void>;
  signInWithApple(): Promise<{ identityToken: string }>;
  savePassword(options: { domain: string; username: string; password: string }): Promise<void>;
}

/** Error code the plugin rejects with when the user closes the sheet. */
export const AUTH_CANCELLED = 'CANCELLED';

export const NativeAuth = registerPlugin<NativeAuthPlugin>('NativeAuth');

export type NativePlatform = 'ios' | 'android' | 'web';

export function getNativePlatform(): NativePlatform {
  try {
    if (!Capacitor.isNativePlatform()) return 'web';
    return Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
  } catch {
    return 'web';
  }
}

export function isAuthCancelled(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === AUTH_CANCELLED;
}
