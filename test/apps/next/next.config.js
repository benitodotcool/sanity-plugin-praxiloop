import {fileURLToPath} from 'node:url'

// The folder above holds node_modules and videos.js.
export default {turbopack: {root: fileURLToPath(new URL('..', import.meta.url))}}
