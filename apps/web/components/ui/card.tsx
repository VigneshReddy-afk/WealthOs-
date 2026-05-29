import { cn } from '@/lib/utils';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'glass' | 'solid' | 'hero';
  hover?: boolean;
  glow?: 'gold' | 'indigo' | 'emerald' | 'none';
}

export function Card({
  variant = 'glass',
  hover = false,
  glow = 'none',
  className,
  children,
  ...props
}: CardProps) {
  const glowStyle = {
    gold: { boxShadow: '0 0 0 1px rgba(245,158,11,0.2), 0 0 32px rgba(245,158,11,0.06)' },
    indigo: { boxShadow: '0 0 0 1px rgba(99,102,241,0.2), 0 0 32px rgba(99,102,241,0.06)' },
    emerald: { boxShadow: '0 0 0 1px rgba(16,185,129,0.2), 0 0 32px rgba(16,185,129,0.06)' },
    none: {},
  }[glow];

  const baseStyle =
    variant === 'glass'
      ? {
          background: 'rgba(255,255,255,0.03)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(255,255,255,0.07)',
        }
      : variant === 'solid'
      ? {
          background: '#0D1526',
          border: '1px solid rgba(255,255,255,0.06)',
        }
      : {
          background: 'linear-gradient(135deg, #0D1A2D 0%, #0A1220 50%, #050B14 100%)',
          border: '1px solid rgba(255,255,255,0.07)',
          boxShadow: '0 4px 40px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05)',
        };

  return (
    <div
      className={cn(
        'rounded-2xl',
        hover && 'transition-all duration-250 hover:border-white/[0.12] hover:shadow-card-hover cursor-pointer',
        className
      )}
      style={{ ...baseStyle, ...glowStyle }}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('px-5 py-4 border-b border-white/[0.05]', className)} {...props}>
      {children}
    </div>
  );
}

export function CardBody({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('p-5', className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn('text-white font-semibold font-display', className)} {...props}>
      {children}
    </h3>
  );
}
