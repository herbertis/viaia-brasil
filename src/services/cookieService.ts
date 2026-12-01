export interface CookiePreferences {
  essential: true;
  preferences: boolean;
  analytics: boolean;
  decidedAt: string;
}

const COOKIE_STORAGE_KEY = 'viaia_cookie_consent_v1';

export function loadCookieConsent(): CookiePreferences | null {
  try {
    const raw = localStorage.getItem(COOKIE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    if (!parsed.decidedAt) return null;
    return {
      essential: true,
      preferences: Boolean(parsed.preferences),
      analytics: Boolean(parsed.analytics),
      decidedAt: parsed.decidedAt,
    };
  } catch {
    return null;
  }
}

export function saveCookieConsent(prefs: CookiePreferences): void {
  try {
    localStorage.setItem(COOKIE_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage limits
  }
  try {
    const value = encodeURIComponent(
      `essential=1&pref=${prefs.preferences ? 1 : 0}&analytics=${prefs.analytics ? 1 : 0}`
    );
    document.cookie = `viaia_consent=${value}; Path=/; Max-Age=15552000; SameSite=Lax`;
  } catch {
    // ignore cookie errors in restricted contexts
  }
}

export function clearCookieConsent(): void {
  try {
    localStorage.removeItem(COOKIE_STORAGE_KEY);
    document.cookie = 'viaia_consent=; Path=/; Max-Age=0; SameSite=Lax';
  } catch {
    // ignore
  }
}
