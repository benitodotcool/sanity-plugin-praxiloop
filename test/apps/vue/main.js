import {createPraxi} from 'praxi/vue'
import {createApp} from 'vue'

import App from './App.vue'

createApp(App).use(createPraxi({controls: true})).mount('main')
