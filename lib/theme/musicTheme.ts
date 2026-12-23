// Music theme: a 1960s record sleeve. Flat bottle green, sleeve yellow and
// near-black vinyl, with plain white paper for everything you read or fill in.
//
// The Tailwind bridge maps every Tailwind spacing and text utility to the
// Astryx tokens of the active theme, so this file also keeps the scale those
// classes were written for: a 4px spacing unit and 12 / 14 / 16 / 18 / 21 / 24.
//
// The sleeve colours themselves (used by the header and the converter hero,
// identical in light and dark mode) live in app/globals.css.

import {defineTheme} from '@astryxdesign/core/theme';
import {matchaIconRegistry, matchaTheme} from '@astryxdesign/theme-matcha';

const FALLBACK =
  'Georgia, "Times New Roman", serif';

export const musicTheme = defineTheme({
  name: 'music',
  extends: matchaTheme,

  typography: {
    // 16 / 1.1425 rounds to 12, 14, 16, 18, 21, 24, 27, 31, 36.
    scale: {base: 16, ratio: 1.1425},
    // Cooper is the lab86.io typeface. Its files are declared in globals.css.
    body: {family: 'Cooper', fallbacks: FALLBACK},
    heading: {family: 'Cooper', fallbacks: FALLBACK},
    code: {
      family: 'ui-monospace',
      fallbacks: '"SF Mono", Monaco, Consolas, monospace',
    },
  },

  tokens: {
    // Accent: green on paper, yellow on vinyl.
    '--color-accent': ['#14613B', '#FFD447'],
    '--color-accent-muted': ['#14613B1A', '#FFD44726'],
    '--color-on-accent': ['#FFFFFF', '#13241A'],
    '--color-text-accent': ['#14613B', '#FFD447'],
    '--color-icon-accent': ['#14613B', '#FFD447'],
    '--color-neutral': ['#13241A12', '#EDF3EC1F'],

    // Surfaces
    '--color-background-body': ['#F2F5F1', '#0E1511'],
    '--color-background-surface': ['#FFFFFF', '#17201A'],
    '--color-background-card': ['#FFFFFF', '#17201A'],
    '--color-background-popover': ['#FFFFFF', '#1D2821'],
    '--color-background-muted': ['#E8EDE6', '#1F2A23'],
    '--color-background-inverted': ['#13241A', '#EDF3EC'],
    '--color-overlay': ['#0E151199', '#000000B3'],
    '--color-overlay-hover': ['#13241A0D', '#EDF3EC12'],
    '--color-overlay-pressed': ['#13241A1A', '#EDF3EC1F'],
    '--color-skeleton': ['#D8E0D6', '#2A372F'],
    '--color-shadow': ['#13241A1A', '#0000004D'],

    // Text and icons
    '--color-text-primary': ['#13241A', '#EDF3EC'],
    '--color-text-secondary': ['#4C5C53', '#A9B8AE'],
    '--color-text-disabled': ['#9AA79F', '#56665C'],
    '--color-on-dark': '#FFFFFF',
    '--color-on-light': '#13241A',
    '--color-icon-primary': ['#13241A', '#EDF3EC'],
    '--color-icon-secondary': ['#5F7066', '#93A399'],
    '--color-icon-disabled': ['#9AA79F', '#56665C'],

    // Borders
    '--color-border': ['#D8E0D6', '#2A372F'],
    '--color-border-emphasized': ['#AEBBB0', '#45564B'],
    '--color-border-control': ['#76877C', '#6D8074'],

    // 4px spacing unit (Astryx default).
    '--spacing-0-5': '2px',
    '--spacing-1': '4px',
    '--spacing-1-5': '6px',
    '--spacing-2': '8px',
    '--spacing-3': '12px',
    '--spacing-4': '16px',
    '--spacing-5': '20px',
    '--spacing-6': '24px',
    '--spacing-7': '28px',
    '--spacing-8': '32px',
    '--spacing-9': '36px',
    '--spacing-10': '40px',
    '--spacing-11': '44px',
    '--spacing-12': '48px',

    // Card corners like a sleeve: barely rounded. Buttons stay pills.
    '--radius-inner': '4px',
    '--radius-element': '8px',
    '--radius-container': '10px',
    '--radius-page': '12px',

    // Control heights at the Astryx defaults.
    '--size-element-sm': '32px',
    '--size-element-md': '36px',
    '--size-element-lg': '44px',

    // Paper lies flat. Only things that float above the page cast a shadow.
    '--shadow-low': 'none',
    '--shadow-med': '0 1px 3px #13241A1F',
    '--shadow-high': '0 6px 20px #13241A29',
  },

  icons: matchaIconRegistry,
});
