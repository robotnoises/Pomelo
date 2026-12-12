import type { Meta, StoryObj } from "@storybook/react-vite"
import { ChevronRight } from "lucide-react"
import { useState } from "react"
import { cn } from "../../lib/utils"
import { Button } from "./button"
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "./collapsible"

const meta = {
    title: "UI/Collapsible",
    parameters: { layout: "centered" },
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const AlbumArtist: Story = {
    render: () => {
        const [open, setOpen] = useState(true)
        return (
            <Collapsible
                open={open}
                onOpenChange={setOpen}
                className="w-64 rounded-xl border border-slate-700 bg-slate-900 p-2"
            >
                <div className="flex items-center gap-1">
                    <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7">
                            <ChevronRight
                                className={cn(
                                    "transition-transform",
                                    open && "rotate-90",
                                )}
                            />
                        </Button>
                    </CollapsibleTrigger>
                    <span className="text-xs text-slate-200">Disney</span>
                </div>
                <CollapsibleContent className="ml-8 space-y-1 pt-1">
                    <div className="rounded-md bg-slate-800 px-2 py-1.5 text-xs text-slate-100">
                        Frozen
                    </div>
                    <div className="px-2 py-1.5 text-xs text-slate-400">
                        Moana
                    </div>
                </CollapsibleContent>
            </Collapsible>
        )
    },
}
