import type { Meta, StoryObj } from "@storybook/react-vite"
import { useMemo, useState } from "react"
import { expect, userEvent, within } from "storybook/test"
import App from "../App"
import { InMemoryPomeloApi } from "../api"
import { AddMusicModal } from "../components/AddMusicModal"
import { DeleteTrackDialog } from "../components/DeleteTrackDialog"
import { SearchDialog } from "../components/SearchDialog"
import { Toolbar } from "../components/Toolbar"
import { Sidebar } from "../components/Sidebar"
import { TrackTable } from "../components/TrackTable"
import { TrackInspector } from "../components/TrackInspector"
import { TransportBar } from "../components/TransportBar"
import { sampleTracks } from "../sampleData"

const meta = {
    title: "Pomelo/Application",
    parameters: { layout: "fullscreen" },
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function FullApplicationStory() {
    const api = useMemo(() => new InMemoryPomeloApi(), [])

    return <App api={api} />
}

const addMusicApi = new InMemoryPomeloApi()

const largeLibrary = Array.from({ length: 500 }, (_, index) => ({
    ...sampleTracks[index % sampleTracks.length],
    id: 1000 + index,
    title: `Library track ${index + 1}`,
    trackNum: (index % 20) + 1,
}))

export const FullApplication: Story = {
    render: () => (
        <div className="h-screen w-screen">
            <FullApplicationStory />
        </div>
    ),
}

export const ToolbarOnly: Story = { render: () => <Toolbar /> }

export const SearchLibrary: Story = {
    render: () => {
        const [value, setValue] = useState("Disney")
        return (
            <SearchDialog
                open
                value={value}
                onOpenChange={() => {}}
                onChange={setValue}
            />
        )
    },
}

export const AddMusic: Story = {
    render: () => (
        <AddMusicModal
            open
            importing={false}
            onOpenChange={() => {}}
            onInspectUrl={(url) => addMusicApi.inspectUrl(url)}
            onUrl={() => {}}
            onLocal={() => {}}
        />
    ),
}

export const AddMusicPlaylist: Story = {
    render: () => (
        <AddMusicModal
            open
            importing={false}
            onOpenChange={() => {}}
            onInspectUrl={(url) => addMusicApi.inspectUrl(url)}
            onUrl={() => {}}
            onLocal={() => {}}
        />
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement.ownerDocument.body)
        const input = await canvas.findByPlaceholderText(
            "YouTube, SoundCloud, or Bandcamp URL",
        )

        await userEvent.type(
            input,
            "https://www.youtube.com/watch?v=demo&list=PL123",
        )
        await userEvent.click(canvas.getByRole("button", { name: "Download" }))

        await expect(canvas.findByText("12 tracks found")).resolves.toBeTruthy()
    },
}

export const DeleteTrack: Story = {
    render: () => (
        <DeleteTrackDialog
            track={sampleTracks[4]}
            open
            deleting={false}
            onOpenChange={() => {}}
            onDelete={() => {}}
        />
    ),
}

export const SidebarOnly: Story = {
    parameters: { layout: "centered" },
    render: () => (
        <div className="h-[650px]">
            <Sidebar
                tracks={sampleTracks}
                filter={{ type: "all" }}
                onFilter={() => {}}
                onOpenSearch={() => {}}
                onRevealLibrary={() => {}}
                onAdd={() => {}}
            />
        </div>
    ),
}

export const TrackList: Story = {
    render: () => (
        <div className="h-[650px] w-[900px]">
            <TrackTable
                tracks={sampleTracks}
                selectedId={1}
                selectedTrackIds={new Set()}
                playingId={1}
                isPlaying={false}
                onSelect={() => {}}
                onSelectionChange={() => {}}
                onPlay={() => {}}
            />
        </div>
    ),
}

export const LargeTrackList: Story = {
    render: () => (
        <div className="h-[650px] w-[900px]">
            <TrackTable
                tracks={largeLibrary}
                selectedId={1000}
                selectedTrackIds={new Set()}
                playingId={1000}
                isPlaying={false}
                onSelect={() => {}}
                onSelectionChange={() => {}}
                onPlay={() => {}}
            />
        </div>
    ),
}

export const Inspector: Story = {
    parameters: { layout: "centered" },
    render: () => (
        <div className="h-[720px]">
            <TrackInspector
                track={sampleTracks[0]}
                saving={false}
                deleting={false}
                onSave={() => {}}
                onChooseCover={() => {}}
                onDelete={() => {}}
                onReveal={() => {}}
            />
        </div>
    ),
}

export const Transport: Story = {
    render: () => (
        <TransportBar
            track={sampleTracks[0]}
            playing={false}
            elapsed={0}
            volume={0.8}
            onToggle={() => {}}
            onPrev={() => {}}
            onNext={() => {}}
            onSeek={() => {}}
            onVolume={() => {}}
        />
    ),
}
