import { AlertCircle, CheckCircle2, Info, X } from "lucide-react"
import { cn } from "../lib/utils"

export type ToastTone = "info" | "success" | "error"

type Props = {
    message: string
    tone?: ToastTone
    actionLabel?: string
    onAction?: () => void
    onDismiss: () => void
}

const icons = {
    info: Info,
    success: CheckCircle2,
    error: AlertCircle,
}

export function AppToast({
    message,
    tone = "info",
    actionLabel,
    onAction,
    onDismiss,
}: Props) {
    const Icon = icons[tone]

    return (
        <div
            role={tone === "error" ? "alert" : "status"}
            className="flex w-[360px] items-start gap-3 rounded-xl border border-slate-700/80 bg-slate-950/95 p-3 text-left shadow-xl backdrop-blur"
        >
            <Icon
                className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    tone === "success" && "text-emerald-400",
                    tone === "error" && "text-red-400",
                    tone === "info" && "text-slate-400",
                )}
                strokeWidth={1.75}
            />
            <span className="min-w-0 flex-1 text-[13px] leading-5 text-slate-200">
                {message}
            </span>
            {actionLabel && onAction && (
                <button
                    type="button"
                    onClick={onAction}
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium text-blue-400 transition-colors hover:bg-slate-800 hover:text-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                >
                    {actionLabel}
                </button>
            )}
            <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss notification"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
            >
                <X className="h-3.5 w-3.5" />
            </button>
        </div>
    )
}
