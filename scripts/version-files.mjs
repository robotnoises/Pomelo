import { readFileSync, writeFileSync } from "node:fs"

export const versionFiles = [
    "package.json",
    "package-lock.json",
    "src-tauri/Cargo.toml",
    "src-tauri/Cargo.lock",
    "src-tauri/tauri.conf.json",
]

function updateJson(path, version) {
    const source = readFileSync(path, "utf8")

    if (path !== "package-lock.json") {
        const updated = source.replace(
            /(^\s*"version": ")[^"]+("[,])/m,
            `$1${version}$2`,
        )
        writeFileSync(path, updated)
        return
    }

    const contents = JSON.parse(source)
    contents.version = version

    if (contents.packages?.[""]) {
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

export function applyVersion(version) {
    updateJson("package.json", version)
    updateJson("package-lock.json", version)
    updateCargoManifest("src-tauri/Cargo.toml", version)
    updateCargoLock("src-tauri/Cargo.lock", version)
    updateJson("src-tauri/tauri.conf.json", version)
}
