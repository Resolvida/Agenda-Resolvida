import { cn } from '@/shared/lib/utils';
import { brand } from '@/shared/config/brand';

type BrandMarkProps = {
  tone?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
};

/**
 * Marca oficial da agenda resolvida. O logotipo horizontal já contém o
 * símbolo e o nome, então usamos a imagem em vez de recriar a tipografia.
 * A imagem tem fundo transparente e tons claros, ideal para superfícies escuras.
 */
export const BrandMark = ({ compact = false, className }: BrandMarkProps) => (
  <img
    src="/brand-logo.png"
    alt={brand.name}
    width={246}
    height={41}
    className={cn(
      'w-auto object-contain',
      compact ? 'h-6' : 'h-7 sm:h-8',
      className,
    )}
  />
);

export default BrandMark;
