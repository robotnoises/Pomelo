import * as React from "react"
import { cn } from "../../lib/utils"

export const Input = React.forwardRef<
    HTMLInputElement,
    React.ComponentProps<"input">
>(({ className, type, ...props }, ref) => (
    <input
        type={type}
        ref={ref}
        className={cn(
            "flex h-9 w-full rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1 text-[13px] text-slate-100 outline-none placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 disabled:opacity-50",
            className,
        )}
        {...props}
    />
))

Input.displayName = "Input"
