import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts ship with the bundle: no request to Google Fonts, so nobody's IP leaves for a typeface.
import '@fontsource/newsreader/latin-400.css'
import '@fontsource/newsreader/latin-500-italic.css'
import '@fontsource/schibsted-grotesk/latin-400.css'
import '@fontsource/schibsted-grotesk/latin-500.css'
import '@fontsource/schibsted-grotesk/latin-600.css'
// Order matters: tokens, then the shared styles, then the components (each brings its own
// stylesheet through App), and the playground's own layout last so it can place them.
import '../tokens/tokens.css'
import '../styles/index.css'
import { App } from './App'
import './playground.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
