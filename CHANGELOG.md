# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.6] - 2026-12-30

### Internal

Nothing changes for users.

- ci: remove the signature of Claude from pull requests

## [0.1.5] - 2026-12-30

### Internal

Nothing changes for users.

- ci: publish on every merge

## [0.1.4] - 2026-12-30

### Fixed

- An import that is cancelled, that fails, or whose item was removed meanwhile no longer leaves its files in your assets. A file that was already there, or that a document uses, stays.
- `uploadVideo` deletes the files it made when it fails or is aborted.

## [0.1.3] - 2026-12-30

### Fixed

- A video whose item is moved to another array, or to a folder, during its import lands where the item now is. Its result was lost without a word.
- An import whose item was removed meanwhile says so, instead of ending as if it had worked.
- Cancel takes an import off its field at once, also while it waits for the video before it.
- `@sanity/ui` is accepted from 4.4.16, as Sanity itself does: a Studio locked on that version no longer gets a second copy of it.

## [0.1.2] - 2026-12-30

### Fixed

- The Sanity commands that read the config in Node, such as `sanity schema validate`, no longer fail with the plugin.
- A `praxi.video` placed directly in an array keeps its `_key` after an import. Sanity asked to add the missing keys.

## [0.1.1] - 2026-12-29

No change in the code: first version published by GitHub Actions, with provenance.

## [0.1.0] - 2026-12-29

### Added

- `praxiInput`: the plugin, with its settings.
- `praxi.video`: a field that splits a video in the browser, as set in the config or by the editor for each video, uploads its files, and writes to the draft or to the open release.
- `encodeVideo` and `uploadVideo`: the two halves of the field, for another interface.

[Unreleased]: https://github.com/brun-network/sanity-plugin-praxi/compare/v0.1.6...HEAD
[0.1.6]: https://github.com/brun-network/sanity-plugin-praxi/compare/v0.1.5...v0.1.6
[0.1.5]: https://github.com/brun-network/sanity-plugin-praxi/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/brun-network/sanity-plugin-praxi/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/brun-network/sanity-plugin-praxi/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/brun-network/sanity-plugin-praxi/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/brun-network/sanity-plugin-praxi/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/brun-network/sanity-plugin-praxi/releases/tag/v0.1.0
