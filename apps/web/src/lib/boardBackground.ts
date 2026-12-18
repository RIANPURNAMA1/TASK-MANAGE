import type { CSSProperties } from 'react';

/**
 * Board backdrops (Trello-style). Stored on the project as a single string:
 *   `preset:<key>` | `color:#rrggbb` | `image:<https url>`
 */
export interface BackgroundPreset {
  key: string;
  label: string;
  css: string;
}

const layers = (...l: string[]) => l.join(', ');

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    key: 'ocean',
    label: 'Laut',
    css: layers('radial-gradient(900px 500px at 15% 0%, #38bdf8aa, transparent 60%)', 'radial-gradient(800px 600px at 100% 100%, #1d4ed8aa, transparent 60%)', 'linear-gradient(135deg, #0ea5e9, #1e3a8a)'),
  },
  {
    key: 'sunset',
    label: 'Senja',
    css: layers('radial-gradient(900px 500px at 85% 0%, #fde047aa, transparent 55%)', 'radial-gradient(900px 600px at 0% 100%, #be185daa, transparent 60%)', 'linear-gradient(135deg, #fb923c, #db2777 60%, #6d28d9)'),
  },
  {
    key: 'forest',
    label: 'Hutan',
    css: layers('radial-gradient(800px 500px at 20% 0%, #86efac88, transparent 60%)', 'radial-gradient(900px 600px at 100% 100%, #064e3baa, transparent 60%)', 'linear-gradient(135deg, #22c55e, #065f46)'),
  },
  {
    key: 'aurora',
    label: 'Aurora',
    css: layers('radial-gradient(800px 500px at 10% 10%, #34d39988, transparent 60%)', 'radial-gradient(900px 600px at 90% 20%, #a78bfaaa, transparent 60%)', 'linear-gradient(160deg, #0f172a, #1e1b4b 55%, #134e4a)'),
  },
  {
    key: 'lavender',
    label: 'Lavender',
    css: layers('radial-gradient(800px 500px at 0% 0%, #f0abfc99, transparent 60%)', 'linear-gradient(135deg, #c4b5fd, #818cf8)'),
  },
  {
    key: 'rose',
    label: 'Mawar',
    css: layers('radial-gradient(800px 500px at 100% 0%, #fecdd3cc, transparent 60%)', 'linear-gradient(135deg, #fb7185, #be123c)'),
  },
  {
    key: 'peach',
    label: 'Persik',
    css: layers('radial-gradient(800px 500px at 20% 0%, #fff7edcc, transparent 60%)', 'linear-gradient(135deg, #fdba74, #f472b6)'),
  },
  {
    key: 'mint',
    label: 'Mint',
    css: layers('radial-gradient(800px 500px at 80% 0%, #ccfbf1cc, transparent 60%)', 'linear-gradient(135deg, #5eead4, #38bdf8)'),
  },
  {
    key: 'midnight',
    label: 'Malam',
    css: layers('radial-gradient(900px 500px at 70% 0%, #3b82f666, transparent 60%)', 'linear-gradient(160deg, #020617, #1e293b)'),
  },
  {
    key: 'sand',
    label: 'Pasir',
    css: layers('radial-gradient(800px 500px at 0% 0%, #fef3c7cc, transparent 60%)', 'linear-gradient(135deg, #e7d3b0, #c4a574)'),
  },
];

export const BACKGROUND_COLORS = ['#2652A0', '#0f766e', '#7c3aed', '#be123c', '#b45309', '#334155', '#16a34a', '#0891b2'];

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Inline style for the board wrapper; undefined means the default backdrop. */
export function backgroundStyle(value: string | null | undefined): CSSProperties | undefined {
  if (!value) return undefined;
  if (value.startsWith('preset:')) {
    const preset = BACKGROUND_PRESETS.find((p) => p.key === value.slice(7));
    return preset ? { background: preset.css, backgroundAttachment: 'fixed' } : undefined;
  }
  if (value.startsWith('color:')) {
    const hex = value.slice(6);
    return HEX.test(hex) ? { backgroundColor: hex } : undefined;
  }
  if (value.startsWith('image:')) {
    const url = value.slice(6);
    if (!/^https:\/\/[^\s"'()<>\\]+$/.test(url)) return undefined;
    return {
      backgroundColor: '#1e293b',
      backgroundImage: `url("${url}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    };
  }
  return undefined;
}

export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:' && /^[^\s"'()<>\\]+$/.test(value) && value.length <= 500;
  } catch {
    return false;
  }
}
