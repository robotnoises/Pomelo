import { cva, type VariantProps } from 'class-variance-authority';
import type * as React from 'react';
import { cn } from '../../lib/utils';
const badgeVariants = cva('inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold', { variants: { variant: { default: 'border-slate-600 bg-slate-700 text-slate-300', success: 'border-emerald-800/70 bg-emerald-950/80 text-emerald-400', warning: 'border-amber-700/70 bg-amber-950/80 text-amber-300', blue: 'border-blue-700/70 bg-blue-950/80 text-blue-300' } }, defaultVariants: { variant: 'default' } });
export function Badge({ className, variant, ...props }: React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>) { return <div className={cn(badgeVariants({ variant }), className)} {...props}/>; }
