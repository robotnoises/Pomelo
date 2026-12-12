import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
    {
        variants: {
            variant: {
                default:
                    "border border-slate-700 bg-slate-800 text-slate-100 hover:border-slate-600 hover:bg-slate-700",
                primary:
                    "border border-blue-500/70 bg-blue-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.12)] hover:bg-blue-500",
                ghost: "text-slate-300 hover:bg-slate-800 hover:text-white",
                destructive:
                    "border border-red-800/70 bg-red-950/20 text-red-300 hover:bg-red-900/70 hover:text-red-100",
            },
            size: {
                default: "h-9 px-3.5",
                sm: "h-8 px-3",
                icon: "h-8 w-8 p-0",
                transport: "h-8 w-8 rounded-full p-0",
            },
        },
        defaultVariants: { variant: "default", size: "default" },
    },
)

export interface ButtonProps
    extends
        React.ButtonHTMLAttributes<HTMLButtonElement>,
        VariantProps<typeof buttonVariants> {
    asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : "button"
        return (
            <Comp
                ref={ref}
                className={cn(buttonVariants({ variant, size }), className)}
                {...props}
            />
        )
    },
)

Button.displayName = "Button"

export { buttonVariants }
