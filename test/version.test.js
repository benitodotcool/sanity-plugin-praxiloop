import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  bumpFor, internalNotes, isAfter, nextVersion, parseCommit, releaseChangelog, releasedNotes,
} from '../scripts/version.js'

const repository = 'https://example.com/repo'

test('reads conventional commits only', () => {
  assert.deepEqual(parseCommit('feat(fr): add a rule'), { type: 'feat', breaking: false })
  assert.deepEqual(parseCommit('feat(vue)!: drop a prop'), { type: 'feat', breaking: true })
  assert.deepEqual(parseCommit('fix: a\n\nBREAKING CHANGE: b'), { type: 'fix', breaking: true })
  assert.deepEqual(parseCommit('build: a'), { type: 'build', breaking: false })
  for (const wrong of ['Creating README.md', 'feature: a', 'fix:a', 'fix: a.', 'Fix: a', 'fix(): a']) {
    assert.equal(parseCommit(wrong), null, wrong)
  }
})

test('the strongest commit decides the bump', () => {
  assert.equal(bumpFor(['docs: a', 'fix: b', 'feat: c']), 'minor')
  assert.equal(bumpFor(['docs: a', 'perf: b']), 'patch')
  assert.equal(bumpFor(['feat: a', 'fix!: b']), 'breaking')
  assert.equal(bumpFor(['docs: a', 'refactor: b', 'not conventional']), 'patch')
  assert.equal(bumpFor([]), null)
})

test('a breaking change is a minor in 0.x and a major after', () => {
  assert.equal(nextVersion('0.0.0', 'breaking'), '0.1.0')
  assert.equal(nextVersion('0.9.3', 'breaking'), '0.10.0')
  assert.equal(nextVersion('1.4.2', 'breaking'), '2.0.0')
  assert.equal(nextVersion('0.9.3', 'major'), '1.0.0')
  assert.equal(nextVersion('1.4.2', 'minor'), '1.5.0')
  assert.equal(nextVersion('1.4.2', 'patch'), '1.4.3')
})

test('dates the unreleased notes, release after release', () => {
  const first = releaseChangelog('# Changelog\n\n## [Unreleased]\n\n### Added\n\n- `$&` rule.\n', {
    version: '0.1.0', previousTag: '', date: '2026-01-01', repository,
  })
  assert.equal(first.notes, '### Added\n\n- `$&` rule.')
  assert.equal(first.text, `# Changelog

## [Unreleased]

## [0.1.0] - 2026-01-01

### Added

- \`$&\` rule.

[Unreleased]: ${repository}/compare/v0.1.0...HEAD
[0.1.0]: ${repository}/releases/tag/v0.1.0
`)

  const pending = first.text.replace('## [Unreleased]\n', '## [Unreleased]\n\n### Fixed\n\n- Quotes.\n')
  const second = releaseChangelog(pending, { version: '0.1.1', previousTag: 'v0.1.0', date: '2026-01-02', repository })
  assert.equal(second.text, `# Changelog

## [Unreleased]

## [0.1.1] - 2026-01-02

### Fixed

- Quotes.

## [0.1.0] - 2026-01-01

### Added

- \`$&\` rule.

[Unreleased]: ${repository}/compare/v0.1.1...HEAD
[0.1.1]: ${repository}/compare/v0.1.0...v0.1.1
[0.1.0]: ${repository}/releases/tag/v0.1.0
`)

  assert.equal(releasedNotes(second.text, '0.1.1'), '### Fixed\n\n- Quotes.')
  assert.equal(releasedNotes(second.text, '0.1.0'), first.notes)
  assert.throws(() => releasedNotes(second.text, '0.2.0'), /no 0\.2\.0 section/)
})

test('writes the notes of a version that users will not notice', () => {
  const fallback = internalNotes(['ci: test on Node 26\n\nBecause.', 'docs: fix a link'])
  assert.equal(fallback, '### Internal\n\nNothing changes for users.\n\n- ci: test on Node 26\n- docs: fix a link')
  for (const forUsers of ['fix: a', 'feat: a', 'perf: a', 'refactor!: a']) {
    assert.equal(internalNotes(['docs: a', forUsers]), '', forUsers)
  }
  const options = { version: '0.1.1', previousTag: 'v0.1.0', date: '2026-01-02', repository, fallback }
  assert.equal(releaseChangelog('## [Unreleased]\n', options).notes, fallback)
  assert.equal(releaseChangelog('## [Unreleased]\n\n- Written.\n', options).notes, '- Written.')
})

test('compares versions as numbers', () => {
  assert.equal(isAfter('0.1.10', '0.1.9'), true)
  assert.equal(isAfter('1.0.0', '0.9.9'), true)
  assert.equal(isAfter('0.1.9', '0.1.10'), false)
  assert.equal(isAfter('0.1.2', '0.1.2'), false)
})

test('refuses to release without notes', () => {
  assert.throws(
    () => releaseChangelog('## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n- A.\n', { version: '0.1.1', repository }),
    /empty/,
  )
})
