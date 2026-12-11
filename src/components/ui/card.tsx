import type * as React from 'react';
import { cn } from '../../lib/utils';
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) { return <div className={cn('rounded-xl border border-slate-700/80 bg-slate-800/70 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,.035)]', className)} {...props}/>; }
export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) { return <div className={cn('p-4', className)} {...props}/>; }
