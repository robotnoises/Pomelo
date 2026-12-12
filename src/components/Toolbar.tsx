import { getCurrentWindow } from "@tauri-apps/api/window"

export function Toolbar() {
    const isTauri = "__TAURI_INTERNALS__" in window

    const handleMouseDown = (event: React.MouseEvent<HTMLElement>) => {
        if (!isTauri || event.button !== 0) return
        void getCurrentWindow().startDragging()
    }

    return (
        <header
            className="mac-toolbar flex h-8 shrink-0 items-center border-b border-slate-800 px-4"
            data-tauri-drag-region
            onMouseDown={handleMouseDown}
        >
            {!isTauri && (
                <div
                    className="flex items-center gap-2"
                    aria-label="Window controls"
                    data-tauri-drag-region
                >
                    <span className="h-3 w-3 rounded-full bg-rose-500" />
                    <span className="h-3 w-3 rounded-full bg-amber-400" />
                    <span className="h-3 w-3 rounded-full bg-emerald-400" />
                </div>
            )}
        </header>
    )
}
