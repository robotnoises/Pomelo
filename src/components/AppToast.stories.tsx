import type { Meta, StoryObj } from "@storybook/react-vite"
import { AppToast } from "./AppToast"

const meta = {
    title: "Pomelo/Notifications",
    component: AppToast,
    args: { onDismiss: () => undefined },
} satisfies Meta<typeof AppToast>

export default meta

type Story = StoryObj<typeof meta>

export const Success: Story = {
    args: {
        message: "Added “Night Drive” to Recent Imports",
        tone: "success",
        actionLabel: "View",
        onAction: () => undefined,
    },
}

export const Error: Story = {
    args: { message: "This media is unavailable", tone: "error" },
}
