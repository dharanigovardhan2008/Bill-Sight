export type AppFontId =
  | 'dm-sans'
  | 'figtree'
  | 'geist'
  | 'ibm-plex-sans'
  | 'inter'
  | 'manrope'
  | 'montserrat'
  | 'nunito-sans'
  | 'open-sans'
  | 'outfit'
  | 'plus-jakarta-sans'
  | 'poppins';

export interface AppFontOption {
  id: AppFontId;
  label: string;
  cssFamily: string;
}

export const APP_FONT_STORAGE_KEY = 'billsight_font';
export const DEFAULT_APP_FONT: AppFontId = 'geist';

export const APP_FONT_OPTIONS: AppFontOption[] = [
  { id: 'dm-sans', label: 'DM Sans', cssFamily: '"DM Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: 'figtree', label: 'Figtree', cssFamily: '"Figtree", ui-sans-serif, system-ui, sans-serif' },
  { id: 'geist', label: 'Geist', cssFamily: '"Geist", ui-sans-serif, system-ui, sans-serif' },
  { id: 'ibm-plex-sans', label: 'IBM Plex Sans', cssFamily: '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: 'inter', label: 'Inter', cssFamily: '"Inter", ui-sans-serif, system-ui, sans-serif' },
  { id: 'manrope', label: 'Manrope', cssFamily: '"Manrope", ui-sans-serif, system-ui, sans-serif' },
  { id: 'montserrat', label: 'Montserrat', cssFamily: '"Montserrat", ui-sans-serif, system-ui, sans-serif' },
  { id: 'nunito-sans', label: 'Nunito Sans', cssFamily: '"Nunito Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: 'open-sans', label: 'Open Sans', cssFamily: '"Open Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: 'outfit', label: 'Outfit', cssFamily: '"Outfit", ui-sans-serif, system-ui, sans-serif' },
  { id: 'plus-jakarta-sans', label: 'Plus Jakarta Sans', cssFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: 'poppins', label: 'Poppins', cssFamily: '"Poppins", ui-sans-serif, system-ui, sans-serif' },
];

export function resolveFontOption(id?: string | null): AppFontOption {
  return APP_FONT_OPTIONS.find((opt) => opt.id === id) ?? APP_FONT_OPTIONS[2];
}

export function applyAppFont(fontId: AppFontId): AppFontOption {
  const option = resolveFontOption(fontId);
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--app-font', option.cssFamily);
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(APP_FONT_STORAGE_KEY, option.id);
  }
  return option;
}
