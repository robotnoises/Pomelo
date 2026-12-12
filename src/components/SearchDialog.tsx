import { Search, X } from "lucide-react"
import { useEffect, useRef } from "react"
import { Button } from "./ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "./ui/dialog"
import { Input } from "./ui/input"

type Props = {
    open: boolean
    value: string
    onOpenChange: (open: boolean) => void
    onChange: (value: string) => void
}

export function SearchDialog({ open, value, onOpenChange, onChange }: Props) {
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (!open) return
        requestAnimationFrame(() => inputRef.current?.select())
    }, [open])

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                showClose={false}
                className="max-w-2xl rounded-2xl"
                onOpenAutoFocus={(event) => {
                    event.preventDefault()
                    inputRef.current?.focus()
                }}
            >
                <DialogTitle className="sr-only">Search library</DialogTitle>
                <DialogDescription className="sr-only">
                    Filter tracks by title, artist, album, album artist, or tag
                </DialogDescription>
                <div className="p-4">
                    <label className="relative block">
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                        <Input
                            ref={inputRef}
                            value={value}
                            onChange={(event) => onChange(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    event.preventDefault()
                                    onOpenChange(false)
                                }
                            }}
                            placeholder="Search library"
                            className="h-16 rounded-xl pl-12 pr-12 text-lg"
                        />
                        {value && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute right-2 top-1/2 h-10 w-10 -translate-y-1/2 text-slate-500"
                                onClick={() => {
                                    onChange("")
                                    inputRef.current?.focus()
                                }}
                                aria-label="Clear search"
                            >
                                <X className="h-5 w-5" />
                            </Button>
                        )}
                    </label>
                    <div className="flex items-center justify-between gap-4 px-1 pt-3 text-[13px] text-slate-500">
                        <span>Title, artist, album, album artist, or tag</span>
                        <span>Enter to view results</span>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
