import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { LayoutBar } from "./LayoutBar"

const meta = {
    title: "Pomelo/Layout Bar",
    component: LayoutBar,
    parameters: { layout: "fullscreen" },
} satisfies Meta<typeof LayoutBar>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
    args: {
        leftVisible: true,
        rightVisible: true,
        onToggleLeft: () => {},
        onToggleRight: () => {},
    },
    render: () => {
        const [leftVisible, setLeftVisible] = useState(true)
        const [rightVisible, setRightVisible] = useState(true)

        return (
            <LayoutBar
                leftVisible={leftVisible}
                rightVisible={rightVisible}
                onToggleLeft={() => setLeftVisible((visible) => !visible)}
                onToggleRight={() => setRightVisible((visible) => !visible)}
            />
        )
    },
}
