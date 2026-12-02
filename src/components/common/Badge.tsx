import React from 'react';
import { cn } from '../../utils/cn';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'outline' | 'slate';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'default',
  size = 'md',
  dot = false,
  children,
  ...props
}) => {
  // Ordinary and healthy states read as plain text; only exceptions (warning / error) keep a coloured chip.
  const plain = variant !== 'warning' && variant !== 'error';
  const variants = {
    default: 'text-slate-600',
    slate: 'text-slate-700',
    primary: 'text-blue-700',
    success: 'text-slate-700',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    error: 'bg-rose-50 text-rose-700 border-rose-200',
    outline: 'text-slate-600',
  };

  const dotColors = {
    default: 'bg-slate-400',
    slate: 'bg-slate-500',
    primary: 'bg-blue-600',
    success: 'bg-slate-400',
    warning: 'bg-amber-500',
    error: 'bg-rose-600',
    outline: 'bg-slate-400',
  };

  const sizes = {
    sm: 'text-caption font-medium gap-1',
    md: 'text-xs font-medium gap-1.5',
    lg: 'text-sm font-medium gap-2',
  };
  const chipPadding = { sm: 'px-2 py-0.5 rounded-md', md: 'px-2.5 py-1 rounded-md', lg: 'px-3 py-1.5 rounded-md' };

  return (
    <span
      className={cn(
        'inline-flex items-center leading-none',
        plain ? 'border-0 bg-transparent px-0' : `border ${chipPadding[size]}`,
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {dot && <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotColors[variant])} />}
      {children}
    </span>
  );
};
