/** Luminância relativa (WCAG) de uma cor #rrggbb. */
export const luminance = (hex: string): number => {
  const channels = hex.match(/[\da-f]{2}/gi)?.map((channel) => parseInt(channel, 16) / 255) ?? [];
  if (channels.length !== 3) return 0;
  return channels.reduce((sum, channel, index) => {
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + linear * [0.2126, 0.7152, 0.0722][index];
  }, 0);
};

/** Texto escuro ou branco, o que contrastar melhor com a cor de fundo. */
export const readableForeground = (hex: string, dark = '#211e1b'): string => (luminance(hex) > 0.4 ? dark : '#ffffff');
