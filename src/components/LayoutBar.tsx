import { PanelLeft, PanelRight } from "lucide-react"
import { Button } from "./ui/button"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "./ui/tooltip"

type Props = {
    leftVisible: boolean
    rightVisible: boolean
    onToggleLeft: () => void
    onToggleRight: () => void
}

export function LayoutBar({
    leftVisible,
    rightVisible,
    onToggleLeft,
    onToggleRight,
}: Props) {
    const isMac = navigator.platform.toLowerCase().includes("mac")

    return (
        <TooltipProvider delayDuration={700}>
            <div className="flex h-7 shrink-0 items-center justify-between border-t border-slate-800 bg-[#111113] px-1.5 text-slate-500">
                <LayoutButton
                    label="Library sidebar"
                    shortcut={isMac ? "⌘B" : "Ctrl B"}
                    pressed={leftVisible}
                    onClick={onToggleLeft}
                >
                    <PanelLeft />
                </LayoutButton>
                <LayoutButton
                    label="Track inspector"
                    shortcut={isMac ? "⌘R" : "Ctrl R"}
                    pressed={rightVisible}
                    onClick={onToggleRight}
                >
                    <PanelRight />
                </LayoutButton>
            </div>
        </TooltipProvider>
    )
}

function LayoutButton({
    label,
    shortcut,
    pressed,
    onClick,
    children,
}: {
    label: string
    shortcut: string
    pressed: boolean
    onClick: () => void
    children: React.ReactNode
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    aria-label={`${pressed ? "Hide" : "Show"} ${label}`}
                    aria-pressed={pressed}
                    className="h-6 w-6 rounded p-0 text-slate-500 hover:bg-slate-800/70 hover:text-slate-200 aria-pressed:text-slate-300"
                    onClick={onClick}
                >
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent side="top">
                {pressed ? "Hide" : "Show"} {label}
                <span className="ml-2 font-mono text-slate-500">
                    {shortcut}
                </span>
            </TooltipContent>
        </Tooltip>
    )
}
