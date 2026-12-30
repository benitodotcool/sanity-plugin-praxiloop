# Contributing

Thanks for helping. Issues and pull requests are welcome, in English.

## Setup

Node 22 or later.

```sh
npm install
npx playwright install chromium   # once
npm test               # sizes, loudness, queue and writes, in Node
npm run test:browser   # a real encode and the field, in Chromium
npm run check          # everything, plus the package lint
```

To try the plugin in a Studio, and its videos in HTML, React, Vue, Next.js and Nuxt, see [test/apps](./test/apps/README.md).

`BROWSER=webkit npm run test:browser` runs them on the engine of Safari.

To see what the plugin makes of a video of yours, `node test/browser/try.js film.mov` encodes it and writes the files and a report in `try/`. With `CHANNEL=chrome` it opens the Chrome of your computer, which reads the HEVC of an iPhone.

## Where things are

| File | Role |
| --- | --- |
| `settings.ts` | Defaults, crop, sizes and limits, as pure functions |
| `dialog.tsx`, `draft.ts` | What the editor chooses for each video |
| `encode.ts` | One video into its files, with mediabunny |
| `audio.ts`, `loudness.ts` | The sound: cut to the sample, one loudness |
| `jobs.ts` | The queue. It outlives the field |
| `document.ts` | Uploads, and which document is written |
| `schema.ts`, `input.tsx` | The type and its field |

Two details matter to the player: a key frame lands on every still, and the sound lasts exactly as long as the video. AAC encoders add silence at the start, so it is measured and skipped.

## Commits

Conventional commits: `type(scope): what changed`, imperative, lowercase, no period. Types: feat, fix, refactor, perf, style, docs, test, build, ci, chore, revert.

One logical change per commit, and no AI signature in the message. CI checks the new commits of every pull request with `scripts/check-commits.sh`, which also runs by hand: `scripts/check-commits.sh origin/main..HEAD`. `.claude/settings.json` keeps Claude Code from adding its signature.

## Branches

A branch is named like a commit: `type/short-summary`, lowercase with hyphens, with the same types and no mention of Claude (`feat/quality-settings`). CI checks the name on every pull request.

## Merging

Every change goes through a pull request, and is merged once CI is green. No review is required: what must not break has a test.

A merged branch is deleted at once, on GitHub and locally. Only the branches of work in progress stay.

## Releases

Maintainers only. Versions follow [Semantic Versioning](https://semver.org). A `feat` bumps the minor and anything else the patch. While in `0.x`, breaking changes bump the minor.

A change that users can notice adds a line to the `Unreleased` section of `CHANGELOG.md`, in the same pull request.

Every merge is published: the default branch and npm always hold the same version.

1. At the end of a pull request, run `npm run release` and push its commit. It picks the version from the commits, dates the changelog and makes the `chore(release): vX.Y.Z` commit. Without a `feat`, `fix`, `perf` or breaking change, it writes the notes itself. Add `-- major` to go to `1.0.0`. CI refuses a pull request that does not raise the version.
2. Merge it. The `Publish` workflow tests, tags the version, publishes to npm with provenance and creates the GitHub release. If it fails, re-run its failed jobs: it publishes the version already tagged.

When another pull request was merged first, drop the release commit, rebase, and run `npm run release` again. The same goes for a commit added after it.

A contributor from outside can leave the version out: a maintainer adds it before the merge.

The workflow has no npm token: npm trusts it as [trusted publisher](https://docs.npmjs.com/trusted-publishers), set for `brun-network/sanity-plugin-praxi` and `publish.yml` in the settings of the package on npmjs.com. Renaming the repository or the workflow file means changing it there too.
