import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { Check, Minus } from "lucide-react"
import { cn } from "../../lib/utils"

export const Checkbox = React.forwardRef<
    React.ElementRef<typeof CheckboxPrimitive.Root>,
    React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
    <CheckboxPrimitive.Root
        ref={ref}
        className={cn(
            "peer h-4 w-4 shrink-0 rounded border border-slate-600 bg-slate-800 focus-visible:ring-2 focus-visible:ring-blue-500/50 data-[state=checked]:border-blue-500 data-[state=checked]:bg-blue-600",
            className,
        )}
        {...props}
    >
        <CheckboxPrimitive.Indicator className="group flex items-center justify-center text-white">
            <Check className="h-3 w-3 group-data-[state=indeterminate]:hidden" />
            <Minus className="hidden h-3 w-3 group-data-[state=indeterminate]:block" />
        </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
))

Checkbox.displayName = "Checkbox"
