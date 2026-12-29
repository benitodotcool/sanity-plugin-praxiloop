export default defineNuxtConfig({
  modules: ['@brun-network/praxi/nuxt'],
  praxi: {controls: true},
  runtimeConfig: {
    public: {
      projectId: process.env.SANITY_STUDIO_PROJECT_ID,
      dataset: process.env.SANITY_STUDIO_DATASET,
      apiHost: process.env.SANITY_STUDIO_API_HOST,
    },
  },
  compatibilityDate: '2026-12-01',
  telemetry: false,
})
