export type TextScale = 'normal' | 'large' | 'xlarge';

export interface AccessibilitySettings {
  textScale: TextScale;
  highContrast: boolean;
  autoReadAloud: boolean;
  readableSpacing: boolean;
  reduceMotion: boolean;
}

const A11Y_STORAGE_KEY = 'viaia_accessibility_settings_v1';

export const DEFAULT_A11Y_SETTINGS: AccessibilitySettings = {
  textScale: 'normal',
  highContrast: false,
  autoReadAloud: false,
  readableSpacing: false,
  reduceMotion: false,
};

export function loadAccessibilitySettings(): AccessibilitySettings {
  try {
    const raw = localStorage.getItem(A11Y_STORAGE_KEY);
    if (!raw) return DEFAULT_A11Y_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AccessibilitySettings>;
    return {
      textScale:
        parsed.textScale === 'large' || parsed.textScale === 'xlarge'
          ? parsed.textScale
          : 'normal',
      highContrast: Boolean(parsed.highContrast),
      autoReadAloud: Boolean(parsed.autoReadAloud),
      readableSpacing: Boolean(parsed.readableSpacing),
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return DEFAULT_A11Y_SETTINGS;
  }
}

export function saveAccessibilitySettings(settings: AccessibilitySettings): void {
  try {
    localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function applyAccessibilitySettingsToDom(settings: AccessibilitySettings): void {
  const root = document.documentElement;
  root.setAttribute('data-text-scale', settings.textScale);
  root.setAttribute('data-contrast', settings.highContrast ? 'high' : 'normal');
  root.setAttribute('data-readable-spacing', settings.readableSpacing ? 'true' : 'false');
  root.setAttribute('data-reduce-motion', settings.reduceMotion ? 'true' : 'false');
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speakPortuguese(text: string, onEnd?: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const clean = stripMarkdownForSpeech(text);
  if (!clean) return false;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = 'pt-BR';
  utterance.rate = 1.02;

  const voices = window.speechSynthesis.getVoices();
  const ptVoice =
    voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
  if (ptVoice) {
    utterance.voice = ptVoice;
  }

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
