import type { Meta, StoryObj } from "@storybook/react-vite"
import { AlbumArtwork } from "./AlbumArtwork"

const meta = {
    title: "Pomelo/Album Artwork",
    component: AlbumArtwork,
    parameters: { layout: "centered" },
    args: { album: "", className: "h-48 w-48" },
} satisfies Meta<typeof AlbumArtwork>

export default meta

type Story = StoryObj<typeof meta>

export const Blank: Story = {}
