# sanity-plugin-praxiloop

A Sanity Studio field for short looping videos. Drop a video: it is encoded in the browser into light MP4 files, posters and a separate sound file, then uploaded to Sanity. No server, no video service.

> **Status: design.** The API is being settled. Nothing is published on npm yet.

## What it will do

- **Encode in the browser**: one silent MP4 per width, WebP posters, sound brought to one loudness.
- **Upload field**: drop, progress, cancel, replace, preview.
- **Schema type** that holds every file of a video.

Play the result with [praxiloop](https://github.com/benitodotcool/praxiloop), or with any player.

## License

[MIT](./LICENSE)
