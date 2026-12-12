/**
 * Curated Free Google Fonts library for Krown Design Studio.
 * All fonts are 100% open-source (SIL Open Font License / Apache 2.0) and loaded
 * on-demand from Google Fonts so they render crisply on the HTML5 canvas & exports.
 */

export interface GoogleFontDef {
  family: string;
  category: 'Display & Flyer' | 'Modern Sans' | 'Elegant Serif' | 'Script & Brush';
  weights?: string;
}

export const GOOGLE_FONTS: GoogleFontDef[] = [
  // Display & Flyer impact fonts
  { family: 'Anton', category: 'Display & Flyer', weights: '400' },
  { family: 'Bebas Neue', category: 'Display & Flyer', weights: '400' },
  { family: 'Oswald', category: 'Display & Flyer', weights: '400;600;700' },
  { family: 'Bangers', category: 'Display & Flyer', weights: '400' },
  { family: 'Righteous', category: 'Display & Flyer', weights: '400' },
  { family: 'Orbitron', category: 'Display & Flyer', weights: '500;700;900' },
  { family: 'Alfa Slab One', category: 'Display & Flyer', weights: '400' },
  { family: 'Black Ops One', category: 'Display & Flyer', weights: '400' },
  { family: 'Russo One', category: 'Display & Flyer', weights: '400' },
  { family: 'Teko', category: 'Display & Flyer', weights: '500;600;700' },
  { family: 'Barlow Condensed', category: 'Display & Flyer', weights: '600;700;800' },
  { family: 'Kanit', category: 'Display & Flyer', weights: '500;700;800' },
  // Modern Sans-Serif
  { family: 'Montserrat', category: 'Modern Sans', weights: '400;600;700;900' },
  { family: 'Poppins', category: 'Modern Sans', weights: '400;600;700;800' },
  { family: 'Inter', category: 'Modern Sans', weights: '400;600;700;800' },
  { family: 'Roboto', category: 'Modern Sans', weights: '400;500;700;900' },
  { family: 'Raleway', category: 'Modern Sans', weights: '400;600;700;800' },
  { family: 'Lato', category: 'Modern Sans', weights: '400;700;900' },
  { family: 'Open Sans', category: 'Modern Sans', weights: '400;600;700;800' },
  { family: 'Space Grotesk', category: 'Modern Sans', weights: '500;700' },
  { family: 'Syne', category: 'Modern Sans', weights: '600;700;800' },
  { family: 'Fredoka', category: 'Modern Sans', weights: '500;600;700' },
  { family: 'Plus Jakarta Sans', category: 'Modern Sans', weights: '500;700;800' },
  { family: 'DM Sans', category: 'Modern Sans', weights: '400;700' },
  // Elegant Serif
  { family: 'Playfair Display', category: 'Elegant Serif', weights: '400;600;700;900' },
  { family: 'Cinzel', category: 'Elegant Serif', weights: '500;700;900' },
  { family: 'Abril Fatface', category: 'Elegant Serif', weights: '400' },
  { family: 'Bodoni Moda', category: 'Elegant Serif', weights: '500;700;900' },
  { family: 'Cormorant Garamond', category: 'Elegant Serif', weights: '500;600;700' },
  { family: 'Merriweather', category: 'Elegant Serif', weights: '400;700;900' },
  // Script & Brush
  { family: 'Lobster', category: 'Script & Brush', weights: '400' },
  { family: 'Pacifico', category: 'Script & Brush', weights: '400' },
  { family: 'Great Vibes', category: 'Script & Brush', weights: '400' },
  { family: 'Dancing Script', category: 'Script & Brush', weights: '500;700' },
  { family: 'Permanent Marker', category: 'Script & Brush', weights: '400' },
  { family: 'Caveat', category: 'Script & Brush', weights: '600;700' },
  { family: 'Satisfy', category: 'Script & Brush', weights: '400' },
  { family: 'Sacramento', category: 'Script & Brush', weights: '400' },
];

const injectedFamilies = new Set<string>();

function buildGoogleFontsHref(defs: GoogleFontDef[]): string {
  const params = defs
    .map((d) => {
      const encoded = d.family.replace(/\s+/g, '+');
      return d.weights ? `family=${encoded}:wght@${d.weights}` : `family=${encoded}`;
    })
    .join('&');
  return `https://fonts.googleapis.com/css2?${params}&display=swap`;
}

/** Preload the top 10 flyer Google Fonts in one lightweight stylesheet request. */
export function preloadFeaturedGoogleFonts(): void {
  if (typeof document === 'undefined') return;
  const featured = GOOGLE_FONTS.filter((f) =>
    [
      'Montserrat',
      'Poppins',
      'Bebas Neue',
      'Oswald',
      'Anton',
      'Playfair Display',
      'Cinzel',
      'Lobster',
      'Great Vibes',
      'Dancing Script',
    ].includes(f.family),
  ).filter((f) => !injectedFamilies.has(f.family));

  if (featured.length === 0) return;
  featured.forEach((f) => injectedFamilies.add(f.family));

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = buildGoogleFontsHref(featured);
  document.head.appendChild(link);
}

/** Dynamically load any Google Font on demand and wait for it to be canvas-ready. */
export async function ensureGoogleFontLoaded(family: string): Promise<void> {
  if (typeof document === 'undefined') return;
  const def = GOOGLE_FONTS.find((f) => f.family.toLowerCase() === family.toLowerCase());
  if (!def) return;

  if (!injectedFamilies.has(def.family)) {
    injectedFamilies.add(def.family);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = buildGoogleFontsHref([def]);
    document.head.appendChild(link);
  }

  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`400 48px "${def.family}"`),
        document.fonts.load(`700 48px "${def.family}"`),
      ]),
      new Promise((resolve) => window.setTimeout(resolve, 2500)),
    ]);
  } catch {
    // Fallback silently if offline
  }
}
