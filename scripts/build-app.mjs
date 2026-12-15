import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { calculateVersion } from "./version.mjs"
import { applyVersion, versionFiles } from "./version-files.mjs"

const originals = new Map(
    versionFiles.map((path) => [path, readFileSync(path, "utf8")]),
)
const { version, previousTag, releaseType } = calculateVersion()

console.log(
    `Building Pomelo ${version} (${releaseType}${previousTag ? ` since ${previousTag}` : ""})`,
)

let exitCode = 1

try {
    applyVersion(version)

    const command = process.platform === "win32" ? "npm.cmd" : "npm"
    const result = spawnSync(command, ["exec", "--", "tauri", "build"], {
        stdio: "inherit",
    })
    exitCode = result.status ?? 1
} finally {
    for (const [path, contents] of originals) {
        writeFileSync(path, contents)
    }
}

process.exit(exitCode)
