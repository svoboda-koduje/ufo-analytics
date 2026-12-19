import './globals.css';
import './deep-analysis.css';

export const metadata = {
  title: 'UAP/UFO Analytics',
  icons: { icon: [
    {url: '/favicon.ico', type: 'image/x-icon', sizes: '16x16 24x24 32x32 48x48 64x64 128x128 256x256'},
    {url: '/favicon.svg', type: 'image/svg+xml', sizes: 'any'}
  ] },
  description: 'Badatelský analytický nástroj pro odtajněné UAP spisy',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="cs">
      <body>
        {children}
      </body>
    </html>
  )
}
