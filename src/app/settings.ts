import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

/** Fonts in groups; every one is bundled (no font CDN), and a font file loads only once it is used. */
export const FONTS: [group: string, fonts: [id: string, label: string, stack: string][]][] = [
  ['Designed for low vision', [
    ['atkinson-next', 'Atkinson Hyperlegible Next', '"Atkinson Hyperlegible Next", sans-serif'],
    ['atkinson', 'Atkinson Hyperlegible (original)', '"Atkinson Hyperlegible", sans-serif'],
    ['lexend', 'Lexend', 'Lexend, sans-serif'],
    ['opendyslexic', 'OpenDyslexic', 'OpenDyslexic, sans-serif'],
  ]],
  ['Sans serif', [
    ['system', 'System default', 'system-ui, sans-serif'],
    ['verdana', 'Verdana', 'Verdana, sans-serif'],
    ['inter', 'Inter', 'Inter, sans-serif'],
    ['source-sans', 'Source Sans 3', '"Source Sans 3", sans-serif'],
    ['noto', 'Noto Sans', '"Noto Sans", sans-serif'],
  ]],
  ['Serif', [
    ['source-serif', 'Source Serif 4', '"Source Serif 4", serif'],
    ['literata', 'Literata', 'Literata, serif'],
    ['merriweather', 'Merriweather', 'Merriweather, serif'],
    ['georgia', 'Georgia', 'Georgia, serif'],
  ]],
  ['Monospace', [
    ['atkinson-mono', 'Atkinson Hyperlegible Mono', '"Atkinson Hyperlegible Mono", monospace'],
    ['mono', 'System monospace', 'ui-monospace, Consolas, monospace'],
  ]],
];
const FONT_STACK = new Map(FONTS.flatMap(([, list]) => list.map(([id, , stack]) => [id, stack])));
export const fontStack = (id: string) => FONT_STACK.get(id) ?? FONT_STACK.get('atkinson-next')!;

export type Theme = 'system' | 'light' | 'dark' | 'hc-dark' | 'hc-light' | 'sepia' | 'custom';
export const THEMES: [Theme, string][] = [
  ['system', 'System'], ['light', 'Light'], ['dark', 'Dark'], ['sepia', 'Sepia'],
  ['hc-dark', 'High contrast dark'], ['hc-light', 'High contrast light'], ['custom', 'Custom'],
];
export type PageMode = 'original' | 'theme' | 'invert' | 'sepia';
export type LensShape = 'circle' | 'square' | 'strip';

export interface Settings {
  theme: Theme;
  customBg: string; customFg: string; customAccent: string;
  pageMode: PageMode;
  font: string;
  /** Comment text size in rem; the interface itself follows browser zoom. */
  commentScale: number;
  lineHeight: number; letterSpacing: number; wordSpacing: number;
  targets: 'regular' | 'large' | 'xl';
  focusWidth: '2' | '4' | '6';
  motion: 'system' | 'reduce' | 'full';
  panelSide: 'right' | 'left';
  panelW: number;
  lensZoom: number; lensSize: number; lensShape: LensShape;
  /** Comment numbers on the pages. Hidden, the highlighted text itself is what to click. */
  showNumbers: boolean;
  showCrops: boolean;
  singleKeys: boolean;
  buttonLabels: 'show' | 'hide';
  speechRate: number;
  voice: string;
  name: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system', customBg: '#000000', customFg: '#ffffff', customAccent: '#ffd60a',
  pageMode: 'original', font: 'atkinson-next', commentScale: 1.125,
  lineHeight: 1.5, letterSpacing: 0, wordSpacing: 0, targets: 'large', focusWidth: '4',
  motion: 'system', panelSide: 'right', panelW: 440, lensZoom: 2.5, lensSize: 320, lensShape: 'circle',
  showNumbers: true, showCrops: true, singleKeys: true, buttonLabels: 'show', speechRate: 1, voice: '', name: '',
};

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(patch),
      // The reviewer's name is not a display setting: keep it.
      reset: () => set((s) => ({ ...DEFAULT_SETTINGS, name: s.name })),
    }),
    {
      name: 'papernotes-settings',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: ({ set: _s, reset: _r, ...s }) => s,
    },
  ),
);
export const settingsNow = () => useSettings.getState();

/* ---- colour maths for the custom theme ---- */
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };
/** Black or white, whichever reads better on the colour. */
export const inkOn = (bg: string) => (contrast(bg, '#000000') >= contrast(bg, '#ffffff') ? '#000000' : '#ffffff');

export function resolvedTheme(theme: Theme): Exclude<Theme, 'system'> {
  if (theme !== 'system') return theme;
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  if (matchMedia('(prefers-contrast: more)').matches) return dark ? 'hc-dark' : 'hc-light';
  return dark ? 'dark' : 'light';
}

export const reduceMotion = () => {
  const m = settingsNow().motion;
  return m === 'reduce' || (m === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
};

/** Mirrors settings onto the root element so the CSS tokens follow them. */
export function applySettings(s: Settings): void {
  const root = document.documentElement;
  const theme = resolvedTheme(s.theme);
  root.dataset.theme = theme;
  const custom: Record<string, string> = {
    '--bg': s.customBg, '--surface': s.customBg, '--surface-2': `color-mix(in srgb, ${s.customBg} 88%, ${s.customFg})`,
    '--surface-3': `color-mix(in srgb, ${s.customBg} 80%, ${s.customFg})`,
    '--ink': s.customFg, '--muted': s.customFg, '--line': s.customFg, '--line-strong': s.customFg,
    '--accent': s.customAccent, '--accent-hover': s.customAccent, '--ring': s.customAccent, '--current': s.customAccent,
    '--accent-ink': inkOn(s.customAccent), '--accent-soft': `color-mix(in srgb, ${s.customBg} 80%, ${s.customAccent})`,
    '--select-bg': s.customAccent, '--select-ink': inkOn(s.customAccent), '--page-bg': s.customBg,
  };
  for (const [k, v] of Object.entries(custom)) {
    if (theme === 'custom') root.style.setProperty(k, v);
    else root.style.removeProperty(k);
  }
  root.style.colorScheme = theme === 'custom' ? (lum(s.customBg) < 0.2 ? 'dark' : 'light') : '';
  const vars: Record<string, string> = {
    '--comment-size': `${s.commentScale}rem`, '--lh': String(s.lineHeight),
    '--ls': `${s.letterSpacing}em`, '--ws': `${s.wordSpacing}em`, '--font': fontStack(s.font),
    '--target': { regular: '2rem', large: '2.75rem', xl: '3.5rem' }[s.targets], '--focus-w': `${s.focusWidth}px`,
    '--panel-w': `${s.panelW}px`,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.dataset.motion = s.motion;
  root.dataset.labels = s.buttonLabels;
  root.dataset.panel = s.panelSide;
  root.dataset.page = s.pageMode;
  root.dataset.numbers = s.showNumbers ? 'show' : 'hide';
}
