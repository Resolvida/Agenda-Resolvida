import type { CSSProperties } from 'react';
import type { SiteStyle } from '@/shared/types/domain';
import { luminance } from '@/shared/lib/color';

export const hexToHsl = (hex: string) => {
  const normalized = hex.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(normalized)) return '43 74% 49%';

  const [red, green, blue] = [0, 2, 4].map((index) => parseInt(normalized.slice(index, index + 2), 16) / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue /= 6;
  }

  return `${Math.round(hue * 360)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
};

export const getThemeStyle = (color: string, style: SiteStyle): CSSProperties => {
  const primary = hexToHsl(color);
  const [primaryHue, primarySaturation, primaryLightness] = primary.split(' ');
  const inkLightness = Math.min(parseFloat(primaryLightness), 30);
  const primaryInk = `${primaryHue} ${primarySaturation} ${inkLightness}%`;
  const foreground = luminance(color) > 0.4 ? '40 15% 15%' : '0 0% 100%';

  return {
    '--primary': primary,
    '--primary-foreground': foreground,
    '--primary-ink': primaryInk,
    '--accent': primary,
    '--accent-foreground': foreground,
    '--ring': primary,
    '--sidebar-primary': primary,
    '--sidebar-primary-foreground': foreground,
    '--sidebar-ring': primary,
    '--radius': style === 'clean' ? '0.5rem' : style === 'bold' ? '0.75rem' : '1.25rem',
    ...(style === 'warm'
      ? { '--background': '36 50% 97%', '--muted': '34 35% 93%', '--border': '34 25% 86%', '--input': '34 25% 86%' }
      : {}),
  } as CSSProperties;
};
