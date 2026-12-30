# sanity-plugin-praxi

**Video in Sanity, without streaming.**

Drop a video in the Studio: your browser splits it into light files, in as many sizes as you want, stored in your Sanity assets. Your site loads the right one at the right time with [praxi](https://github.com/brun-network/praxi) and its player, or plays them with any other: they are plain MP4s, images and audio. No streaming service, no other account.

> **Status: first version.** Used in a live Studio with Chrome, on an HDR video of an iPhone, a 4K one and a film of ten minutes. The settings may still change before 1.0. To try it, see [test/apps](https://github.com/brun-network/sanity-plugin-praxi/tree/main/test/apps).

## Install

```sh
npm install @brun-network/sanity-plugin-praxi
```

Sanity Studio 6.28 or later, version 7 included.

```ts
// sanity.config.ts
import {praxiInput} from '@brun-network/sanity-plugin-praxi'

export default defineConfig({
  // ...
  plugins: [praxiInput()],
})
```

```ts
// In any document
defineField({name: 'video', type: 'praxi.video'})
```

The field takes a dropped or selected video, asks how to split it, shows its progress, and can be cancelled. Videos are encoded one at a time. The editor can close the field, not the tab: the work happens there. An import that is cancelled, that fails, or whose field is removed meanwhile leaves no file in your assets.

## What it stores

| File | Default |
| --- | --- |
| Silent MP4s (H.264) | 360, 540 and 720 wide |
| Stills (WebP, or JPEG when encoded in Safari), taken from the video | At 0, 2 and 4 seconds |
| The sound (AAC), as long as the video | Brought to -16 LUFS. None when the video is silent |

Every line is a choice, see the settings. The original is not uploaded unless you ask for it, and its metadata, the position of the phone included, is left out of the files. Everything is written to the draft, or to the version of the release the editor is in.

## Settings

```ts
praxiInput({
  renditions: [360, 720, 1080, 'source'],
  quality: 'high',
  maxRenditionSize: 8_000_000,
})
```

| Setting | Default | |
| --- | --- | --- |
| `renditions` | `[360, 540, 720]` | The versions, one or twenty: widths, `'source'` for the whole width, or `{width, bitrate}`. None is larger than the video |
| `quality` | `'medium'` | `'low'` halves the bitrate, `'high'` nearly doubles it |
| `maxRenditionSize` | no limit | Most bytes for each version. Its bitrate is lowered to stay under, and the import stops when it cannot |
| `aspectRatio` | the whole picture | Crops around the centre, such as `'4:5'` |
| `posterTimes` | `[0, 2, 4]` | Seconds of the stills. `[]` makes none |
| `frameRate` | `30` | Frames per second. `'source'` keeps those of the video |
| `keyFrameInterval` | one on every still, 2 at most | Seconds between key frames, where a player can seek at once. Stills at whole or half seconds get one |
| `audio` | `{bitrate: 160_000, loudness: -16, embed: false}` | `false` leaves the sound out. `loudness: false` keeps its level. `embed: true` puts it in the MP4s instead of its own file |
| `original` | `false` | Stores the original file too, untouched, metadata included |

Without a `bitrate`, it follows the size of the picture: 2.5 Mb/s at 1280 × 720 in medium quality.

### For each video

On import, a dialog starts from these settings and lets the editor change them, with the weight each version will have. You decide what it shows, and what the field takes:

| Setting | Default | |
| --- | --- | --- |
| `editorChoices` | `true` | `false` imports at once. A list keeps some settings: `['renditions', 'quality']` |
| `maxFileSize` | no limit | Heaviest video taken, in bytes |
| `maxDuration` | no limit | Longest video taken, in seconds |

### For each field

A field can have its own, which win over those of the plugin:

```ts
defineField({
  name: 'cover',
  type: 'praxi.video',
  options: {aspectRatio: '16:9', maxDuration: 30, editorChoices: ['quality']},
})
```

## On your site

The value holds the files and what a player needs to choose between them:

```groq
video{
  duration, width, height, hasSound,
  renditions[]{width, height, "url": file.asset->url},
  posters[]{time, "url": image.asset->url},
  "audio": audio.asset->url,
  "original": source.file.asset->url
}
```

### With praxi

```ts
import {CLIP, sanityPoster} from '@brun-network/praxi/sanity'

const QUERY = defineQuery(`*[_type == 'page'][0]{'clip': video{${CLIP}}}`)
```

praxi plays the sound from its own file: leave `embed` off.

### With a plain `<video>`

```ts
praxiInput({renditions: [1280], posterTimes: [0], audio: {embed: true}})
```

One MP4 with its sound, and one still for `poster`.

## Your own field, or no field

The two halves of the field work alone:

```ts
import {encodeVideo, uploadVideo} from '@brun-network/sanity-plugin-praxi'

const encoded = await encodeVideo(file, settings, {onProgress, signal})
const value = await uploadVideo(client, encoded, {original: file, onProgress, signal})
```

`encodeVideo` gives the files as blobs and uploads nothing. `uploadVideo` puts them in your assets and returns the value of a `praxi.video` field, for you to write. Leave `original` out to not store it. An upload that fails or is aborted deletes the files it made.

## Browsers

The encoding uses WebCodecs, in Chrome, Edge and Safari. Browsers without an AAC encoder load one when they need it. HDR videos, as an iPhone films by default, come out in SDR. Chrome keeps the colours it shows for them; Safari makes them paler, and the field says so. For a whole folder at once, use [`praxi encode`](https://github.com/brun-network/praxi#make-them-with-one-command) and ffmpeg.

## What fits in a Sanity plan

The Free plan includes 100 GB of assets and 100 GB of bandwidth a month ([pricing](https://www.sanity.io/pricing), December 2026). Bandwidth is the limit you meet first: it counts every view, and the images and API calls of the site too. As an example, at 1 MB per video, 100 GB is about 100,000 videos loaded.

On the Free plan, Sanity blocks public access until the next month once the quota is used up ([details](https://www.sanity.io/docs/platform-management/plans-and-payments)). For a site with a lot of traffic, take a paid plan. The files are plain MP4s, not a stream that changes quality as it plays: for films or live video, a streaming service remains the better tool.

## Contributing

See [CONTRIBUTING.md](https://github.com/brun-network/sanity-plugin-praxi/blob/main/CONTRIBUTING.md).

## License

[MIT](https://github.com/brun-network/sanity-plugin-praxi/blob/main/LICENSE)

It installs [mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0) and its AAC encoder, which contains FFmpeg code (LGPL).
