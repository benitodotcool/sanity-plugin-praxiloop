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

Maintainers only. Versions follow [Semantic Versioning](https://semver.org). While in `0.x`, breaking changes bump the minor.

1. Move the `Unreleased` notes of `CHANGELOG.md` under the new version.
2. `npm version patch|minor|major -m "chore(release): v%s"`.
3. `git push --follow-tags`. The `Publish` workflow tests, publishes to npm and creates the GitHub release.

The first release is published by hand, since npm accepts a trusted publisher only for a package that exists: after step 2, `npm login`, then `npm publish --access public`, then step 3, where the workflow skips a version already on npm.

Right before the second release, add `brun-network/sanity-plugin-praxi` and `publish.yml` as [trusted publisher](https://docs.npmjs.com/trusted-publishers) in the settings of the package on npmjs.com, with `npm publish` ticked. It expires when no release uses it within two days.
