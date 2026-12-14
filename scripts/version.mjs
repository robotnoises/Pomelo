import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const SEMVER_TAG = /^v(\d+)\.(\d+)\.(\d+)$/
const BREAKING_COMMIT = /^[a-z]+(?:\([^)]*\))?!:/i
const FEATURE_COMMIT = /^feat(?:\([^)]*\))?!?:/i

function git(args) {
    return execFileSync("git", args, { encoding: "utf8" }).trim()
}

function parseVersion(version) {
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)$/)

    if (!match) {
        throw new Error(`Invalid semantic version: ${version}`)
    }

    return match.slice(1).map(Number)
}

function latestVersionTag() {
    const tags = git(["tag", "--merged", "HEAD", "--list", "v*.*.*"])
        .split("\n")
        .filter((tag) => SEMVER_TAG.test(tag))

    return tags.sort((left, right) => {
        const leftVersion = parseVersion(left.slice(1))
        const rightVersion = parseVersion(right.slice(1))

        for (let index = 0; index < leftVersion.length; index += 1) {
            if (leftVersion[index] !== rightVersion[index]) {
                return rightVersion[index] - leftVersion[index]
            }
        }

        return 0
    })[0]
}

function commitsSince(tag) {
    const range = tag ? `${tag}..HEAD` : "HEAD"
    const log = git(["log", range, "--format=%s%x1f%b%x1e"])

    if (!log) {
        return []
    }

    return log
        .split("\x1e")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => {
            const [subject, body = ""] = entry.split("\x1f")
            return { subject: subject.trim(), body: body.trim() }
        })
}

function increment(version, releaseType) {
    const [major, minor, patch] = parseVersion(version)

    if (releaseType === "major") {
        return `${major + 1}.0.0`
    }

    if (releaseType === "minor") {
        return `${major}.${minor + 1}.0`
    }

    return `${major}.${minor}.${patch + 1}`
}

export function calculateVersion() {
    const packageVersion = JSON.parse(
        readFileSync("package.json", "utf8"),
    ).version
    const tag = latestVersionTag()
    const commits = commitsSince(tag)

    if (!tag) {
        return {
            version: packageVersion,
            previousTag: null,
            releaseType: "baseline",
            commits,
        }
    }

    if (commits.length === 0) {
        return {
            version: tag.slice(1),
            previousTag: tag,
            releaseType: "none",
            commits,
        }
    }

    const hasBreakingChange = commits.some(
        ({ subject, body }) =>
            BREAKING_COMMIT.test(subject) ||
            /(^|\n)BREAKING CHANGE:/i.test(body),
    )
    const hasFeature = commits.some(({ subject }) =>
        FEATURE_COMMIT.test(subject),
    )
    const releaseType = hasBreakingChange
        ? "major"
        : hasFeature
          ? "minor"
          : "patch"

    return {
        version: increment(tag.slice(1), releaseType),
        previousTag: tag,
        releaseType,
        commits,
    }
}

const isMainModule =
    process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]

if (isMainModule) {
    const result = calculateVersion()

    if (process.argv.includes("--json")) {
        console.log(JSON.stringify(result, null, 2))
    } else {
        console.log(result.version)
    }
}
