import React from "react"
import ReactDOM from "react-dom/client"
import App from "./App"
import { InMemoryPomeloApi, TauriPomeloApi } from "./api"
import "./styles.css"

const api =
    "__TAURI_INTERNALS__" in window
        ? new TauriPomeloApi()
        : new InMemoryPomeloApi()

ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
        <App api={api} />
    </React.StrictMode>,
)
