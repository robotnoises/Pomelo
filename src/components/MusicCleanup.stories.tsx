import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, userEvent, within } from "storybook/test"
import {
    AbracadabraButton,
    CleanupConfirmationDialog,
    CleanupProgressDialog,
    FinalReviewDialog,
    SuggestionReviewDialog,
    UnmatchedTracksDialog,
    type CleanupSuggestion,
} from "./MusicCleanup"

const meta = {
    title: "Pomelo/Music cleanup",
    parameters: { layout: "fullscreen" },
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const cover = (title: string, background: string, accent: string) =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500">
            <rect width="500" height="500" fill="${background}"/>
            <circle cx="250" cy="225" r="138" fill="none" stroke="${accent}" stroke-width="16"/>
            <circle cx="250" cy="225" r="18" fill="${accent}"/>
            <path d="M92 397h316" stroke="${accent}" stroke-width="5"/>
            <text x="250" y="438" text-anchor="middle" fill="${accent}" font-family="Arial" font-size="28" letter-spacing="5">${title.toUpperCase()}</text>
        </svg>
    `)}`

const suggestions: CleanupSuggestion[] = [
    {
        album: "In Rainbows",
        albumArtist: "Radiohead",
        release: "2007 · Original release",
        sourceUrl:
            "https://musicbrainz.org/release-group/b1392450-e666-3926-a536-22c65f834433",
        artworkUrl: cover("In Rainbows", "#151515", "#e7e2d8"),
        libraryMatchCount: 4,
        confidence: "Strong match",
        alternatives: [
            {
                releaseId: "alternate-release",
                release: "2007 · US · 10 of 10 selected tracks matched",
                matchedTrackCount: 10,
                averageScore: 0.97,
            },
        ],
        tracks: [
            {
                id: 101,
                beforeTitle: "Radiohead - 15 Step (Audio)",
                title: "15 Step",
                artist: "Radiohead",
                trackNumber: 1,
            },
            {
                id: 102,
                beforeTitle: "Bodysnatchers HQ",
                title: "Bodysnatchers",
                artist: "Radiohead",
                trackNumber: 2,
            },
            {
                id: 103,
                beforeTitle: "Nude - radiohead lyrics",
                title: "Nude",
                artist: "Radiohead",
                trackNumber: 3,
            },
            {
                id: 104,
                beforeTitle: "Weird Fishes Arpeggi",
                title: "Weird Fishes/Arpeggi",
                artist: "Radiohead",
                trackNumber: 4,
            },
        ],
    },
    {
        album: "The Bends",
        albumArtist: "Radiohead",
        release: "1995 · UK release",
        sourceUrl:
            "https://musicbrainz.org/release-group/8f4685ea-8c7f-3032-a857-20c20780d43a",
        artworkUrl: cover("The Bends", "#d8d2c8", "#27272a"),
        libraryMatchCount: 0,
        confidence: "Likely match",
        tracks: [
            {
                id: 105,
                beforeTitle: "Fake Plastic Trees official",
                title: "Fake Plastic Trees",
                artist: "Radiohead",
                trackNumber: 4,
            },
            {
                id: 106,
                beforeTitle: "Just (Remastered)",
                title: "Just",
                artist: "Radiohead",
                trackNumber: 7,
            },
        ],
    },
]

const unmatchedTracks = [
    {
        id: 201,
        title: "Live at the Basement 01",
        artist: "Radiohead",
        duration: "4:12",
    },
    {
        id: 202,
        title: "Live at the Basement 02",
        artist: "Radiohead",
        duration: "5:03",
    },
    {
        id: 203,
        title: "Live at the Basement 03",
        artist: "Radiohead",
        duration: "3:48",
    },
]

export const WandInTrackHeader: Story = {
    render: () => (
        <div className="flex h-screen items-center justify-center bg-[#0b0b0c] p-10">
            <section className="mac-content flex h-[420px] w-[860px] flex-col overflow-hidden rounded-xl border border-slate-800 shadow-2xl">
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 px-4">
                    <div className="flex items-baseline gap-2">
                        <strong className="text-[13px] font-medium text-slate-100">
                            Radiohead
                        </strong>
                        <span className="font-mono text-xs text-slate-500">
                            14 tracks
                        </span>
                    </div>
                    <AbracadabraButton />
                </div>
                <div className="grid grid-cols-[56px_1.4fr_1fr_1fr] border-b border-slate-800 bg-slate-800/80 px-4 py-3 text-xs text-slate-500">
                    <span>#</span>
                    <span>Title</span>
                    <span>Artist</span>
                    <span>Album</span>
                </div>
                {suggestions[0].tracks.map((track) => (
                    <div
                        key={track.id}
                        className="grid grid-cols-[56px_1.4fr_1fr_1fr] border-b border-slate-800/80 px-4 py-4 text-[13px]"
                    >
                        <span className="font-mono text-slate-600">—</span>
                        <span className="text-slate-200">
                            {track.beforeTitle}
                        </span>
                        <span className="text-slate-400">Radiohead</span>
                        <span className="text-slate-500">Unsorted Tracks</span>
                    </div>
                ))}
            </section>
        </div>
    ),
}

export const Confirmation: Story = {
    render: () => {
        const [open, setOpen] = useState(true)

        return (
            <div className="h-screen bg-[#0b0b0c]">
                <CleanupConfirmationDialog
                    open={open}
                    scopeLabel="Not Organized"
                    trackCount={20}
                    onOpenChange={setOpen}
                    onConfirm={() => {}}
                />
            </div>
        )
    },
}

export const SuggestedAlbumHints: Story = {
    render: () => {
        const [open, setOpen] = useState(true)

        return (
            <div className="h-screen bg-[#0b0b0c]">
                <CleanupConfirmationDialog
                    open={open}
                    scopeLabel="Selected from All Tracks"
                    trackCount={21}
                    initialHints={{
                        albumArtist: "Foo Fighters",
                        album: "The Essential Foo Fighters",
                        supportCount: 16,
                    }}
                    onOpenChange={setOpen}
                    onConfirm={() => {}}
                />
            </div>
        )
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement.ownerDocument.body)

        await expect(
            canvas.getByLabelText("Album Artist (optional)"),
        ).toHaveValue("Foo Fighters")
        await expect(canvas.getByLabelText("Album (optional)")).toHaveValue(
            "The Essential Foo Fighters",
        )
        await expect(
            canvas.getByText("Suggested from 16 of 21 selected tracks"),
        ).toBeInTheDocument()
    },
}

export const ReleaseMatchingHints: Story = {
    ...Confirmation,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement.ownerDocument.body)

        await userEvent.click(canvas.getByText("Refine"))
        await userEvent.type(
            canvas.getByLabelText("Album Artist (optional)"),
            "Foo Fighters",
        )
        await userEvent.type(
            canvas.getByLabelText("Album (optional)"),
            "The Essential Foo Fighters",
        )
        await expect(
            canvas.getByRole("link", { name: "Search MusicBrainz" }),
        ).toHaveAttribute(
            "href",
            expect.stringContaining("The%20Essential%20Foo%20Fighters"),
        )
        await userEvent.type(
            canvas.getByLabelText("MusicBrainz release URL or ID (optional)"),
            "https://musicbrainz.org/release/1bd1f882-3c91-409d-aa67-0e8927782300",
        )
        await expect(
            canvas.getByRole("button", { name: "Find suggestions" }),
        ).toBeEnabled()
    },
}

export const MatchingProgress: Story = {
    render: () => (
        <div className="h-screen bg-[#0b0b0c]">
            <CleanupProgressDialog
                open
                scopeLabel="Not Organized"
                currentTrack="Matching “Weird Fishes/Arpeggi”…"
                completed={6}
                totalTracks={20}
                onOpenChange={() => {}}
                onCancel={() => {}}
            />
        </div>
    ),
}

export const MatchingProgressStarting: Story = {
    render: () => (
        <div className="h-screen bg-[#0b0b0c]">
            <CleanupProgressDialog
                open
                scopeLabel="Selected from All Tracks"
                currentTrack="Comparing album editions…"
                completed={0}
                totalTracks={1}
                onOpenChange={() => {}}
                onCancel={() => {}}
            />
        </div>
    ),
}

export const SuggestionCarousel: Story = {
    render: () => {
        const [index, setIndex] = useState(0)
        const [decisions, setDecisions] = useState<
            Record<number, "accepted" | "skipped">
        >({})

        return (
            <div className="h-screen bg-[#0b0b0c]">
                <SuggestionReviewDialog
                    open
                    suggestion={suggestions[index]}
                    position={index + 1}
                    total={suggestions.length}
                    decision={decisions[index]}
                    onOpenChange={() => {}}
                    onPrevious={() =>
                        setIndex((value) => Math.max(0, value - 1))
                    }
                    onNext={() =>
                        setIndex((value) =>
                            Math.min(suggestions.length - 1, value + 1),
                        )
                    }
                    onAccept={() =>
                        setDecisions((value) => ({
                            ...value,
                            [index]: "accepted",
                        }))
                    }
                    onSkip={() =>
                        setDecisions((value) => ({
                            ...value,
                            [index]: "skipped",
                        }))
                    }
                    onReview={() => {}}
                />
            </div>
        )
    },
}

export const UnmatchedBulkEdit: Story = {
    render: () => (
        <div className="h-screen bg-[#0b0b0c]">
            <UnmatchedTracksDialog
                open
                tracks={unmatchedTracks}
                position={3}
                total={3}
                onOpenChange={() => {}}
                onPrevious={() => {}}
                onAccept={() => {}}
                onSkip={() => {}}
                onReview={() => {}}
            />
        </div>
    ),
}

export const FinalReview: Story = {
    render: () => (
        <div className="h-screen bg-[#0b0b0c]">
            <FinalReviewDialog
                open
                changeGroups={3}
                trackCount={12}
                artworkCount={2}
                onOpenChange={() => {}}
                onBack={() => {}}
                onApply={() => {}}
            />
        </div>
    ),
}

export const FinalReviewWithoutChanges: Story = {
    render: () => (
        <div className="h-screen bg-[#0b0b0c]">
            <FinalReviewDialog
                open
                changeGroups={0}
                trackCount={0}
                artworkCount={0}
                onOpenChange={() => {}}
                onBack={() => {}}
                onApply={() => {}}
            />
        </div>
    ),
}
