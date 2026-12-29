# Test apps

The smallest app possible for each framework. They all read the same films from the same Sanity dataset, and play them with [praxi](https://github.com/brun-network/praxi).

| App | Command | Address |
| --- | --- | --- |
| Studio, with the plugin of this repository | `npm run studio` | http://localhost:3333 |
| HTML | `npm run html` | http://localhost:4310 |
| React | `npm run react` | http://localhost:4311 |
| Vue | `npm run vue` | http://localhost:4312 |
| Next.js | `npm run next` | http://localhost:4313 |
| Nuxt | `npm run nuxt` | http://localhost:4314 |

## With a Sanity project of your own

1. Make a project with a **public** dataset, on [sanity.io/manage](https://www.sanity.io/manage).
2. In its API settings, add the addresses above to the CORS origins. Only the Studio needs credentials.
3. In the root of the repository, `npm install && npm run build`.
4. In this folder, `npm install`, then `cp .env.example .env` and fill it in. Git ignores `.env`.
5. `npm run studio`, create a film, drop a video in it, publish. Then start any other app.

After a change in the plugin, build it again: the Studio uses `dist`.

## Without Sanity

`npm test` starts each app in turn and checks that it plays a film. A stub answers instead of Sanity, so it needs no project: this is what CI runs. It also builds the Studio. `npm run test:live` does the same with the project of `.env`.

## Add a framework

Make its folder, list it in `workspaces` of `package.json` and in `APPS` of `start.js`, and add its name to `apps.test.js`.
