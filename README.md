# sanity-plugin-praxi

**Split a video into light files, right in Sanity Studio.**

Drop a video in a field: your browser splits it into several sizes, stills and a sound file, stored in your Sanity assets. What you build with them is up to you: the files are plain MP4s, images and audio, for [praxi](https://github.com/brun-network/praxi) and its player that adapts, or for any other. No streaming service, no other account.

> **Status: in development.** Not on npm yet. The encoding and the field work in tests; they have not been used in a live Studio yet.

## Install

```sh
npm install sanity-plugin-praxi
```

Sanity Studio 6.28 or later, version 7 included.

```ts
// sanity.config.ts
import {praxi} from 'sanity-plugin-praxi'

export default defineConfig({
  // ...
  plugins: [praxi()],
})
```

```ts
// In any document
defineField({name: 'video', type: 'praxiVideo'})
```

The field takes a dropped or selected video, shows its progress, and can be cancelled. Videos are encoded one at a time. The editor can close the field, not the tab: the work happens there.

## What it stores

| File | Default |
| --- | --- |
| Silent MP4s (H.264) | 360, 540 and 720 wide |
| Stills (WebP, or JPEG when encoded in Safari), taken from the video | At 0, 2 and 4 seconds |
| The sound (AAC), as long as the video | Brought to -16 LUFS. None when the video is silent |

Every line is a choice, see the settings. The original is not uploaded unless you ask for it, and its metadata, the position of the phone included, is left out of the files. Everything is written to the draft, or to the version of the release the editor is in.

## Settings

```ts
praxi({
  renditions: [
    {width: 360, bitrate: 600_000},
    {width: 720, bitrate: 2_500_000},
  ],
  aspectRatio: '4:5',
  audio: false,
})
```

| Setting | Default | |
| --- | --- | --- |
| `renditions` | 360, 540, 720 | `{width, bitrate}`, in any number. A small video is never scaled up |
| `aspectRatio` | the whole picture | Crops around the centre, such as `'4:5'` |
| `posterTimes` | `[0, 2, 4]` | Seconds of the stills. `[]` makes none |
| `frameRate` | `30` | Frames per second. `'source'` keeps those of the video |
| `keyFrameInterval` | one on every still, 2 at most | Seconds between key frames, where a player can seek at once. Stills at whole or half seconds get one |
| `audio` | `{bitrate: 160_000, loudness: -16, embed: false}` | `false` leaves the sound out. `loudness: false` keeps its level. `embed: true` puts it in the MP4s instead of its own file |
| `original` | `false` | Stores the original file too, untouched, metadata included |

A field can have its own, which win over those of the plugin:

```ts
defineField({name: 'cover', type: 'praxiVideo', options: {aspectRatio: '16:9'}})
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
import {CLIP, sanityPoster} from 'praxi/sanity'

const QUERY = defineQuery(`*[_type == 'page'][0]{'clip': video{${CLIP}}}`)
```

praxi plays the sound from its own file: leave `embed` off.

### With a plain `<video>`

```ts
praxi({renditions: [{width: 1280, bitrate: 4_000_000}], posterTimes: [0], audio: {embed: true}})
```

One MP4 with its sound, and one still for `poster`.

## Your own field, or no field

The two halves of the field work alone:

```ts
import {encodeVideo, uploadVideo} from 'sanity-plugin-praxi'

const encoded = await encodeVideo(file, settings, {onProgress, signal})
const value = await uploadVideo(client, encoded, {original: file, onProgress, signal})
```

`encodeVideo` gives the files as blobs and uploads nothing. `uploadVideo` puts them in your assets and returns the value of a `praxiVideo` field, for you to write. Leave `original` out to not store it.

## Browsers

The encoding uses WebCodecs, in Chrome, Edge and Safari. Browsers without an AAC encoder load one when they need it. HDR videos are encoded without tone mapping: the field warns that their colours may look flat. For those, or for a whole folder at once, use [`praxi encode`](https://github.com/brun-network/praxi#make-them-with-one-command) and ffmpeg.

## What fits in a Sanity plan

The Free plan includes 100 GB of assets and 100 GB of bandwidth a month ([pricing](https://www.sanity.io/pricing), December 2026). Bandwidth is the limit you meet first: it counts every view, and the images and API calls of the site too. As an example, at 1 MB per video, 100 GB is about 100,000 videos loaded.

On the Free plan, Sanity blocks public access until the next month once the quota is used up ([details](https://www.sanity.io/docs/platform-management/plans-and-payments)). For a site with a lot of traffic, take a paid plan. The files are whole MP4s, not a stream cut in chunks: for long videos, a streaming service remains the better tool.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE)

It installs [mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0) and its AAC encoder, which contains FFmpeg code (LGPL).
