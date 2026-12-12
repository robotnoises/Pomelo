import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { Input } from "./input"
import { Checkbox } from "./checkbox"
import { Slider } from "./slider"
import { Label } from "./label"

const meta = {
    title: "UI/Form Controls",
    parameters: { layout: "centered" },
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Controls: Story = {
    render: () => {
        const [checked, setChecked] = useState(true)
        const [value, setValue] = useState([64])
        return (
            <div className="w-80 space-y-5 rounded-xl border border-slate-700 bg-slate-900 p-5">
                <div className="space-y-1.5">
                    <Label>Search</Label>
                    <Input placeholder="Search title, artist, album..." />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                    <Checkbox
                        checked={checked}
                        onCheckedChange={(next) => setChecked(next === true)}
                    />
                    Include compilations
                </label>
                <div className="space-y-2">
                    <Label>Volume</Label>
                    <Slider value={value} onValueChange={setValue} max={100} />
                </div>
            </div>
        )
    },
}
