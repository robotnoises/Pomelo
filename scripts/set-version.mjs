import { applyVersion } from "./version-files.mjs"

const version = process.argv[2]

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error("Usage: node scripts/set-version.mjs <major.minor.patch>")
}

applyVersion(version)

console.log(`Updated source versions to ${version}`)
