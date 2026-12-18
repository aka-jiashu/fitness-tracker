import { useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';
const DARK_THEME_COLOR = '#07090f';
const LIGHT_THEME_COLOR = '#eef4fb';

const listeners = new Set<() => void>();
let initialized = false;

function getDarkMediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia('(prefers-color-scheme: dark)');
}

function prefersDarkOS(): boolean {
  return getDarkMediaQuery()?.matches ?? true;
}

export function getStoredTheme(): ThemeMode | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : null;
  } catch {
    return null;
  }
}

export function getResolvedTheme(): ThemeMode {
  const stored = getStoredTheme();
  if (stored) return stored;
  return prefersDarkOS() ? 'dark' : 'light';
}

function applyThemeToDocument(stored: ThemeMode | null, resolved: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const isDark = resolved === 'dark';
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.dataset.theme = resolved;

  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaScheme) metaScheme.setAttribute('content', stored ?? 'light dark');

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
}

function syncAndNotify(): void {
  applyThemeToDocument(getStoredTheme(), getResolvedTheme());
  listeners.forEach((fn) => fn());
}

function ensureListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  const mql = getDarkMediaQuery();
  mql?.addEventListener('change', syncAndNotify);
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === STORAGE_KEY) syncAndNotify();
  });
}

/**
 * 遵循 Modern Web Guidance 两态切换规范：
 * 切向当前渲染主题的反色；若目标恰好等于当前 OS 偏好，则移除持久化覆盖以恢复跟随系统。
 */
export function toggleTheme(): void {
  const current = getResolvedTheme();
  const target: ThemeMode = current === 'dark' ? 'light' : 'dark';
  const osTheme: ThemeMode = prefersDarkOS() ? 'dark' : 'light';

  try {
    if (typeof localStorage !== 'undefined') {
      if (target === osTheme) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, target);
      }
    }
  } catch {
    // Ignore storage quota/access errors; still apply in-memory theme on document
  }

  applyThemeToDocument(target === osTheme ? null : target, target);
  listeners.forEach((fn) => fn());
}

function subscribe(listener: () => void): () => void {
  ensureListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme(): {
  theme: ThemeMode;
  isDark: boolean;
  toggleTheme: () => void;
} {
  const theme = useSyncExternalStore<ThemeMode>(subscribe, getResolvedTheme, () => 'dark');
  return {
    theme,
    isDark: theme === 'dark',
    toggleTheme,
  };
}
