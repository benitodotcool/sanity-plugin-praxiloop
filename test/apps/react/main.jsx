import {PraxiProvider, PraxiVideo} from '@brun-network/praxi/react'
import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'

import {films} from '../videos.vite.js'

createRoot(document.querySelector('main')).render(
  <StrictMode>
    <PraxiProvider controls>
      {films.map(({title, clip}) => (
        <section key={clip.id}>
          <h2>{title}</h2>
          <PraxiVideo clip={clip} style={{width: 360, aspectRatio: '16 / 9'}} />
        </section>
      ))}
    </PraxiProvider>
  </StrictMode>,
)
