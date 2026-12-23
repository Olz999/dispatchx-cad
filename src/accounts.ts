// Client side of user accounts (framework). The register / sign-in / onboarding pages will be built on this.
// Everything goes through the Electron main process, which owns the account file and the password hashes.
import { useSyncExternalStore } from 'react';
import RULES from './shared/account-rules.json';

export type Account = { hasRecovery?: boolean; id: string; email: string; operatorId: string; username: string; displayName: string; createdAt: number; lastLoginAt: number; emailVerified: boolean; role: string };
export type AccountResult = { recoveryKey?: string; ok: boolean; error?: string; errors?: Record<string, string>; account?: Account };
export type NewAccount = { email: string; password: string; username: string; displayName: string; operatorId?: string };

const api = () => (window as any).api?.account as any | undefined;
const NONE: AccountResult = { ok: false, error: 'Accounts are not available here.' };

let cur: Account | null = null, ready = false;
const subs = new Set<() => void>();
const set = (a: Account | null) => { cur = a; ready = true; subs.forEach((f) => f()); };
if (typeof window !== 'undefined') { api()?.current?.().then((a: Account | null) => set(a || null)).catch(() => set(null)); api()?.onChange?.((a: Account | null) => set(a || null)); }

/** The signed-in account, or null when playing as a guest. */
export const useAccount = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur);
export const accountsReady = () => ready;
export const accountRules = RULES;

export const accounts = {
  /** Local checks that match the main process rules, for instant form feedback. The main process always checks again. */
  validate(f: Partial<NewAccount>, only?: (keyof NewAccount)[]): Record<string, string> {
    const e: Record<string, string> = {}, w = (k: string) => !only || only.includes(k as any);
    if (w('email')) { const v = (f.email || '').trim(); if (!v) e.email = 'Enter your email address.'; else if (v.length > RULES.email.max || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) e.email = 'Enter a valid email address.'; }
    if (w('password')) { const v = f.password || '', r = RULES.password; if (v.length < r.min) e.password = `Use at least ${r.min} characters.`; else if (v.length > r.max) e.password = `Use ${r.max} characters or fewer.`; else if (!/[A-Za-z]/.test(v)) e.password = 'Include at least one letter.'; else if (!/[0-9]/.test(v)) e.password = 'Include at least one number.'; }
    if (w('username')) { const v = (f.username || '').trim().toLowerCase(), r = RULES.username; if (v.length < r.min || v.length > r.max || !new RegExp(r.pattern).test(v)) e.username = `Username: ${r.hint}.`; }
    if (w('operatorId') && f.operatorId) { const v = f.operatorId.trim(), r = RULES.operatorId; if (v.length < r.min || v.length > r.max || !new RegExp(r.pattern).test(v)) e.operatorId = `Operator ID: ${r.hint}.`; }
    if (w('displayName')) { const v = (f.displayName || '').trim(), r = RULES.displayName; if (v.length < r.min) e.displayName = 'Enter a display name.'; else if (v.length > r.max) e.displayName = `Use ${r.max} characters or fewer.`; }
    return e;
  },
  available: (f: { email?: string; username?: string; operatorId?: string }): Promise<Record<string, boolean>> => api()?.available(f) ?? Promise.resolve({}),
  suggestOperatorId: (): Promise<string> => api()?.suggestOperatorId() ?? Promise.resolve(''),
  register: (f: NewAccount, o?: { signIn?: boolean; remember?: boolean }): Promise<AccountResult> => api()?.register(f, o) ?? Promise.resolve(NONE),
  login: (identifier: string, password: string, remember = true): Promise<AccountResult> => api()?.login({ identifier, password, remember }) ?? Promise.resolve(NONE),
  resetPassword: (identifier: string, recoveryKey: string, newPassword: string): Promise<AccountResult> => api()?.resetPassword({ identifier, recoveryKey, newPassword }) ?? Promise.resolve(NONE),
  newRecoveryKey: (password: string): Promise<AccountResult> => api()?.newRecoveryKey({ password }) ?? Promise.resolve(NONE),
  logout: (): Promise<AccountResult> => api()?.logout() ?? Promise.resolve(NONE),
  updateProfile: (f: Partial<Pick<Account, 'displayName' | 'username' | 'operatorId'>>): Promise<AccountResult> => api()?.update(f) ?? Promise.resolve(NONE),
  changePassword: (password: string, newPassword: string): Promise<AccountResult> => api()?.changePassword({ password, newPassword }) ?? Promise.resolve(NONE),
  changeEmail: (password: string, email: string): Promise<AccountResult> => api()?.changeEmail({ password, email }) ?? Promise.resolve(NONE),
  remove: (password: string): Promise<AccountResult> => api()?.remove({ password }) ?? Promise.resolve(NONE),
};
