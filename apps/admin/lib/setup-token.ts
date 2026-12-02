"use client";

/**
 * The 2FA setup token travels from login/invite to /setup-2fa in
 * sessionStorage (this tab only, gone when it closes) — never in the URL,
 * where it would land in history and server logs.
 */
const KEY = "admin-setup-token";
export const saveSetupToken = (t: string) => sessionStorage.setItem(KEY, t);
export const readSetupToken = () => sessionStorage.getItem(KEY);
export const clearSetupToken = () => sessionStorage.removeItem(KEY);
