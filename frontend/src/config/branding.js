/**
 * Branding configuration — single source of truth for institutional identity.
 *
 * NOTE ON OFFICIALITY
 * -------------------
 * The repository does not ship an official university logo file, and no
 * verified official colour specification was available during this work.
 * The values below are therefore a *professional academic identity* that is
 * intentionally neutral, high-contrast and configurable — they are not
 * presented as official Haramaya University brand specifications.
 *
 * To adopt official assets later:
 *  1. drop the logo into `frontend/public/` (e.g. `public/brand/hu-logo.svg`)
 *  2. set `logoUrl` below
 *  3. adjust `palette` (mirrors the CSS custom properties in `src/index.css`)
 * No component reads colours directly, so nothing else needs to change.
 */

export const BRANDING = {
  institution: "Haramaya University",
  system: "Student Information System",
  shortName: "Haramaya SIS",
  abbreviation: "HU",
  motto: "Academic Records & Student Services",
  logoUrl: null, // e.g. "/brand/hu-logo.svg" once an official asset exists
  supportEmail: "sis-support@haramaya.edu.et",
  palette: {
    // Descriptive only — the rendered values live in src/index.css.
    primary: "Institutional blue (--brand-600)",
    accent: "Academic gold (--accent-600)",
    surface: "Neutral surfaces with 1px hairline borders",
  },
  theme: {
    // Restrained by design: hairline borders, small radii, minimal shadows.
    radius: "0.5rem",
    defaultMode: "light",
  },
};

export default BRANDING;
