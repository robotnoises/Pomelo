import type * as React from "react"
import { cn } from "../../lib/utils"

export function Card({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cn(
                "rounded-xl border border-slate-700/70 bg-slate-800/70 text-slate-100",
                className,
            )}
            {...props}
        />
    )
}

export function CardContent({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) {
    return <div className={cn("p-4", className)} {...props} />
}
