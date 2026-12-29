import {createPraxi} from '@brun-network/praxi/vue'
import {createApp} from 'vue'

import App from './App.vue'

createApp(App).use(createPraxi({controls: true})).mount('main')
