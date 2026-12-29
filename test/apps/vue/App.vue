<script setup>
import {PraxiVideo} from '@brun-network/praxi/vue'

import {films} from '../videos.vite.js'
</script>

<template>
  <section v-for="{title, clip} in films" :key="clip.id">
    <h2>{{ title }}</h2>
    <PraxiVideo :clip="clip" style="width: 360px; aspect-ratio: 16 / 9" />
  </section>
</template>
