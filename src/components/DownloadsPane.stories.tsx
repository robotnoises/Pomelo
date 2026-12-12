import type { Meta, StoryObj } from "@storybook/react-vite"
import { DownloadsPane } from "./DownloadsPane"
import { DownloadToast } from "./DownloadToast"
import type { DownloadJob } from "../types"

const now = Date.now()
const jobs: DownloadJob[] = [
    {
        id: "1",
        source: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        status: "downloading",
        startedAt: now - 42_000,
    },
    {
        id: "2",
        source: "https://www.youtube.com/playlist?list=PL123",
        status: "preparing",
        startedAt: now - 8_000,
        title: "Weekend Road Trip",
        playlist: true,
        entryCount: 18,
    },
    {
        id: "3",
        source: "https://bandcamp.com/track/night-drive",
        status: "completed",
        startedAt: now - 184_000,
        finishedAt: now - 17_000,
        title: "Night Drive",
        artist: "Northbound",
        album: "After Hours",
    },
    {
        id: "4",
        source: "https://example.com/private-track",
        status: "failed",
        startedAt: now - 32_000,
        finishedAt: now - 10_000,
        error: "This media is unavailable",
    },
]

const meta = {
    title: "Pomelo/Downloads",
    parameters: { layout: "fullscreen" },
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Queue: Story = {
    render: () => (
        <div className="h-screen w-screen">
            <DownloadsPane
                jobs={jobs}
                onRetry={() => undefined}
                onDismiss={() => undefined}
                onRevealLog={() => undefined}
            />
        </div>
    ),
}

export const ActiveToast: Story = {
    render: () => (
        <div className="flex h-screen w-screen items-end justify-end bg-slate-900 p-4">
            <DownloadToast jobs={jobs} onOpen={() => {}} />
        </div>
    ),
}
