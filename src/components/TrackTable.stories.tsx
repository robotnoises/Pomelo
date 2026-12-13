import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, userEvent, within } from "storybook/test"
import { sampleTracks } from "../sampleData"
import { TrackTable } from "./TrackTable"

const meta = {
    title: "Pomelo/Track table",
    component: TrackTable,
    parameters: { layout: "fullscreen" },
    args: {
        tracks: [],
        selectedId: null,
        selectedTrackIds: new Set<number>(),
        playingId: null,
        isPlaying: false,
        onSelect: () => undefined,
        onSelectionChange: () => undefined,
        onPlay: () => undefined,
    },
} satisfies Meta<typeof TrackTable>

export default meta

type Story = StoryObj<typeof meta>

function SelectionExample() {
    const tracks = sampleTracks.slice(0, 8)
    const [selectedId, setSelectedId] = useState<number | null>(
        tracks[0]?.id ?? null,
    )
    const [selectedTrackIds, setSelectedTrackIds] = useState<Set<number>>(
        new Set(),
    )

    return (
        <div className="flex h-screen bg-slate-950 p-8 text-slate-100">
            <div className="mac-content flex min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-800">
                <TrackTable
                    tracks={tracks}
                    filterLabel="All Tracks"
                    selectedId={selectedId}
                    selectedTrackIds={selectedTrackIds}
                    playingId={null}
                    isPlaying={false}
                    onSelect={(track) => setSelectedId(track.id)}
                    onSelectionChange={(trackIds) =>
                        setSelectedTrackIds(new Set(trackIds))
                    }
                    onPlay={() => undefined}
                    onCleanup={() => undefined}
                />
            </div>
        </div>
    )
}

export const BulkSelection: Story = {
    render: () => <SelectionExample />,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement)

        await expect(
            canvas.queryByRole("button", {
                name: "Find metadata suggestions",
            }),
        ).not.toBeInTheDocument()

        await userEvent.click(
            canvas.getByRole("checkbox", {
                name: `Select ${sampleTracks[0].title}`,
            }),
        )

        await expect(canvas.getByText("1 selected")).toBeInTheDocument()
        await expect(
            canvas.getByRole("button", {
                name: "Find metadata suggestions",
            }),
        ).toBeInTheDocument()
    },
}

export const SelectAll: Story = {
    render: () => <SelectionExample />,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement)

        await userEvent.click(
            canvas.getByRole("checkbox", {
                name: "Select all tracks in this view",
            }),
        )

        await expect(
            canvas.getByText(`${sampleTracks.slice(0, 8).length} selected`),
        ).toBeInTheDocument()
    },
}
