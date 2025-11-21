/**
 * Branding configuration for multi-tenant support
 *
 * Each domain can have custom branding including:
 * - Logo
 * - Colors (primary, secondary, accent)
 * - App name
 * - Support contact
 */

export interface BrandingConfig {
  appName: string;
  logoUrl?: string;
  faviconUrl?: string;
  colors: {
    primary: string;      // Main brand color
    secondary: string;    // Secondary brand color
    accent: string;       // Accent/highlight color
  };
  support: {
    email: string;
    phone?: string;
  };
  footer?: {
    organizationName: string;
    copyrightText?: string;
  };
}

/**
 * Domain-to-branding mapping
 * Add new entries here for each county/district
 */
const BRANDING_MAP: Record<string, BrandingConfig> = {
  // Default branding (Dismissify)
  'dismissify.com': {
    appName: 'Dismissify',
    logoUrl: '/logo.png',
    colors: {
      primary: '#3b82f6',    // Blue
      secondary: '#10b981',  // Green
      accent: '#f59e0b',     // Orange
    },
    support: {
      email: 'support@dismissify.com',
    },
    footer: {
      organizationName: 'Dismissify',
      copyrightText: '© 2025 Dismissify. All rights reserved.',
    },
  },

  // Example: Lake County
  'school.lakecounty.gov': {
    appName: 'Lake County Schools',
    logoUrl: '/branding/lakecounty-logo.png',
    colors: {
      primary: '#1e40af',    // Dark Blue
      secondary: '#059669',  // Emerald
      accent: '#dc2626',     // Red
    },
    support: {
      email: 'schooldismissal@lakecounty.gov',
      phone: '(555) 123-4567',
    },
    footer: {
      organizationName: 'Lake County Public Schools',
      copyrightText: '© 2025 Lake County Public Schools. All rights reserved.',
    },
  },

  // Example: Orange County
  'dismissal.orangecounty.gov': {
    appName: 'Orange County School Dismissal',
    logoUrl: '/branding/orangecounty-logo.png',
    colors: {
      primary: '#ea580c',    // Orange
      secondary: '#0891b2',  // Cyan
      accent: '#7c3aed',     // Purple
    },
    support: {
      email: 'support@orangecounty.gov',
      phone: '(555) 987-6543',
    },
    footer: {
      organizationName: 'Orange County Schools',
      copyrightText: '© 2025 Orange County Schools. All rights reserved.',
    },
  },

  // Cloud Run default (for testing)
  '*.run.app': {
    appName: 'Dismissify (Testing)',
    colors: {
      primary: '#3b82f6',
      secondary: '#10b981',
      accent: '#f59e0b',
    },
    support: {
      email: 'support@dismissify.com',
    },
    footer: {
      organizationName: 'Dismissify',
    },
  },

  // Localhost default (for development)
  'localhost': {
    appName: 'Dismissify (Dev)',
    colors: {
      primary: '#3b82f6',
      secondary: '#10b981',
      accent: '#f59e0b',
    },
    support: {
      email: 'dev@dismissify.com',
    },
    footer: {
      organizationName: 'Dismissify Development',
    },
  },
};

/**
 * Get branding configuration for the current domain
 */
export function getBrandingConfig(): BrandingConfig {
  const host = window.location.hostname;

  // Direct match
  if (BRANDING_MAP[host]) {
    return BRANDING_MAP[host];
  }

  // Wildcard match for Cloud Run
  if (host.includes('.run.app')) {
    return BRANDING_MAP['*.run.app'];
  }

  // Localhost
  if (host.includes('localhost')) {
    return BRANDING_MAP['localhost'];
  }

  // Default fallback
  return BRANDING_MAP['dismissify.com'];
}

/**
 * Apply branding colors to CSS variables
 * Call this on app initialization
 */
export function applyBrandingColors(config: BrandingConfig) {
  const root = document.documentElement;

  // Convert hex to HSL for CSS variables (Tailwind uses HSL)
  const hexToHSL = (hex: string) => {
    // Remove # if present
    hex = hex.replace('#', '');

    // Convert to RGB
    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;

    // Find min and max
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }

    return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  };

  // Apply colors as CSS variables
  root.style.setProperty('--color-primary', hexToHSL(config.colors.primary));
  root.style.setProperty('--color-secondary', hexToHSL(config.colors.secondary));
  root.style.setProperty('--color-accent', hexToHSL(config.colors.accent));

  // Update meta theme color
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', config.colors.primary);
  }

  // Update favicon if provided
  if (config.faviconUrl) {
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) {
      favicon.setAttribute('href', config.faviconUrl);
    }
  }

  // Update title
  document.title = `${config.appName} - School Dismissal Management`;
}
