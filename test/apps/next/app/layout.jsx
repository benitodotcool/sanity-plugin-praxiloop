import {PraxiProvider} from '@brun-network/praxi/react'

export const metadata = {title: 'Next.js'}

export default function Layout({children}) {
  return (
    <html lang="en">
      <body>
        <PraxiProvider controls>{children}</PraxiProvider>
      </body>
    </html>
  )
}
