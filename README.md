# sanity-plugin-praxiloop

**Fast video loops, straight from Sanity. No streaming service.**

Drop a video in the Studio: it is compressed in your browser and stored as light files in your Sanity assets. One place for all your content, no other account to pay or plug in, and the quota of your Sanity plan put to use, the free one included. Pair it with [praxiloop](https://github.com/benitodotcool/praxiloop) to play many videos at once, smoothly.

> **Status: design.** The API is being settled. Nothing is published on npm yet.

## What it will do

- **Encode in the browser**: one silent MP4 per width, WebP posters, sound brought to one loudness.
- **Upload field**: drop, progress, cancel, replace, preview.
- **Schema type** that holds every file of a video.

## What fits in a Sanity plan

The Free plan includes 100 GB of assets and 100 GB of bandwidth a month ([pricing](https://www.sanity.io/pricing), December 2026). Bandwidth is the limit you meet first: it counts every view, and the images and API calls of the site too. As an example, at 1 MB per loop, 100 GB is about 100,000 loops loaded.

On the Free plan, Sanity blocks public access until the next month once the quota is used up ([details](https://www.sanity.io/docs/platform-management/plans-and-payments)). For a site with a lot of traffic, take a paid plan. For long videos, a streaming service remains the better tool.

## License

[MIT](./LICENSE)
