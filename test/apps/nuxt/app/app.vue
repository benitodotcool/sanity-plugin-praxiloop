<script setup>
import {getFilms} from '../../videos.js'

const config = useRuntimeConfig().public
const {data: films} = await useAsyncData('films', () => getFilms(config))

useHead({title: 'Nuxt'})
</script>

<template>
  <main>
    <section v-for="{title, clip} in films" :key="clip.id">
      <h2>{{ title }}</h2>
      <PraxiVideo :clip="clip" style="width: 360px; aspect-ratio: 16 / 9" />
    </section>
  </main>
</template>
