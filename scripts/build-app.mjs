import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { calculateVersion } from "./version.mjs"

const versionFiles = [
    "package.json",
    "package-lock.json",
    "src-tauri/Cargo.toml",
    "src-tauri/Cargo.lock",
    "src-tauri/tauri.conf.json",
]

function updateJson(path, version) {
    const contents = JSON.parse(readFileSync(path, "utf8"))
    contents.version = version

    if (path === "package-lock.json" && contents.packages?.[""]) {
        contents.packages[""].version = version
    }

    writeFileSync(path, `${JSON.stringify(contents, null, 2)}\n`)
}

function updateCargoManifest(path, version) {
    const contents = readFileSync(path, "utf8")
    const updated = contents.replace(
        /(\[package\][\s\S]*?\nversion = ")[^"]+("\n)/,
        `$1${version}$2`,
    )
    writeFileSync(path, updated)
}

function updateCargoLock(path, version) {
    const contents = readFileSync(path, "utf8")
    const updated = contents.replace(
        /(\[\[package\]\]\nname = "pomelo"\nversion = ")[^"]+("\n)/,
        `$1${version}$2`,
    )
    writeFileSync(path, updated)
}

function applyVersion(version) {
    updateJson("package.json", version)
    updateJson("package-lock.json", version)
    updateCargoManifest("src-tauri/Cargo.toml", version)
    updateCargoLock("src-tauri/Cargo.lock", version)
    updateJson("src-tauri/tauri.conf.json", version)
}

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
