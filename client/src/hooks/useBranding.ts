import { useEffect, useMemo } from 'react';
import { getBrandingConfig, applyBrandingColors, type BrandingConfig } from '@/config/branding';

/**
 * Hook to get and apply branding configuration
 *
 * Usage:
 * const branding = useBranding();
 * console.log(branding.appName); // "Lake County Schools"
 */
export function useBranding(): BrandingConfig {
  const branding = useMemo(() => getBrandingConfig(), []);

  useEffect(() => {
    // Apply branding colors on mount
    applyBrandingColors(branding);
  }, [branding]);

  return branding;
}
