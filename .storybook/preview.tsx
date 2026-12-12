import type { Preview } from "@storybook/react-vite"
import "../src/styles.css"

const preview: Preview = {
    parameters: {
        layout: "centered",
        backgrounds: {
            default: "Pomelo",
            values: [{ name: "Pomelo", value: "#0f1420" }],
        },
        controls: {
            matchers: { color: /(background|color)$/i, date: /Date$/i },
        },
        a11y: { test: "todo" },
    },
    decorators: [
        (Story) => (
            <div className="dark text-slate-100">
                <Story />
            </div>
        ),
    ],
}

export default preview
