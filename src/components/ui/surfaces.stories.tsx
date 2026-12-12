import type { Meta, StoryObj } from "@storybook/react-vite"
import { Badge } from "./badge"
import { Card, CardContent } from "./card"
import { Separator } from "./separator"

const meta = { title: "UI/Surfaces" } satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const CardsAndBadges: Story = {
    render: () => (
        <Card className="w-80">
            <CardContent>
                <div className="flex items-center justify-between">
                    <strong className="text-sm">Track status</strong>
                    <Badge variant="success">Organized</Badge>
                </div>
                <Separator className="my-4" />
                <div className="flex gap-2">
                    <Badge>MP3 320k</Badge>
                    <Badge variant="warning">Importing</Badge>
                    <Badge variant="blue">Playing</Badge>
                </div>
            </CardContent>
        </Card>
    ),
}
