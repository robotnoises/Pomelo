import type { Meta, StoryObj } from "@storybook/react-vite"
import { FolderOpen, Plus } from "lucide-react"
import { Button } from "./button"

const meta = {
    title: "UI/Button",
    component: Button,
    tags: ["autodocs"],
    args: { children: "Button" },
} satisfies Meta<typeof Button>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Primary: Story = {
    args: {
        variant: "primary",
        children: (
            <>
                <Plus />
                Add Music
            </>
        ),
    },
}

export const Secondary: Story = {
    args: {
        children: (
            <>
                <FolderOpen />
                Reveal in Finder
            </>
        ),
    },
}

export const Ghost: Story = { args: { variant: "ghost" } }
export const Disabled: Story = { args: { disabled: true } }
