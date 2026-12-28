# sanity-plugin-praxiloop

**Fast video loops, straight from Sanity. No streaming service.**

Drop a video in the Studio: it is compressed in your browser and stored as light files in your Sanity assets. One place for all your content, no other account to pay or plug in, and the quota of your Sanity plan put to use, the free one included. Pair it with [praxiloop](https://github.com/brun-network/praxiloop) to play many videos at once, smoothly.

> **Status: in development.** Not on npm yet. The encoding and the field work in tests; they have not been used in a live Studio yet.

## Install

```sh
npm install sanity-plugin-praxiloop
```

Sanity Studio 6.28 or later, version 7 included.

```ts
// sanity.config.ts
import {videoLoops} from 'sanity-plugin-praxiloop'

export default defineConfig({
  // ...
  plugins: [videoLoops()],
})
```

```ts
// In any document
defineField({name: 'video', type: 'videoLoop'})
```

The field takes a dropped or selected video, shows its progress, and can be cancelled. Videos are encoded one at a time. The editor can close the field, not the tab: the work happens there.

## What it stores

| File | Default |
| --- | --- |
| Silent MP4s (H.264) | 360, 540 and 720 wide |
| Stills (WebP, or JPEG when encoded in Safari), taken from the video | At 0, 2 and 4 seconds |
| The sound (AAC), as long as the video | Brought to -16 LUFS. None when the video is silent |

The original is not uploaded. Its metadata, the position of the phone included, is left out. Everything is written to the draft, or to the version of the release the editor is in.

## Settings

```ts
videoLoops({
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
| `posterTimes` | `[0, 2, 4]` | Seconds of the stills, whole or half |
| `frameRate` | `30` | Frames per second |
| `audio` | `{bitrate: 160_000, loudness: -16}` | `false` leaves the sound out |

A field can have its own, which win over those of the plugin:

```ts
defineField({name: 'cover', type: 'videoLoop', options: {aspectRatio: '16:9'}})
```

## On your site

With [praxiloop](https://github.com/brun-network/praxiloop):

```ts
import {CLIP, sanityPoster} from 'praxiloop/sanity'

const QUERY = defineQuery(`*[_type == 'series'][0]{'clips': medias[].video{${CLIP}}}`)
```

With another player, the files are plain assets: `video.renditions[]{width, 'url': file.asset->url}`.

## Your own upload

```ts
import {encodeVideo} from 'sanity-plugin-praxiloop'

const {renditions, posters, audio, duration} = await encodeVideo(file, settings, {onProgress, signal})
```

It gives the files as blobs, without uploading them.

## Browsers

The encoding uses WebCodecs, in Chrome, Edge and Safari. Browsers without an AAC encoder load one when they need it. HDR videos are encoded without tone mapping: the field warns that their colours may look flat. For those, or for a whole folder at once, use [`praxiloop encode`](https://github.com/brun-network/praxiloop#make-them-with-one-command) and ffmpeg.

## What fits in a Sanity plan

The Free plan includes 100 GB of assets and 100 GB of bandwidth a month ([pricing](https://www.sanity.io/pricing), December 2026). Bandwidth is the limit you meet first: it counts every view, and the images and API calls of the site too. As an example, at 1 MB per loop, 100 GB is about 100,000 loops loaded.

On the Free plan, Sanity blocks public access until the next month once the quota is used up ([details](https://www.sanity.io/docs/platform-management/plans-and-payments)). For a site with a lot of traffic, take a paid plan. For long videos, a streaming service remains the better tool.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE)

It installs [mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0) and its AAC encoder, which contains FFmpeg code (LGPL).
