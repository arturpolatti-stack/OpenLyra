import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts ship with the bundle: no request to Google Fonts, so nobody's IP leaves for a typeface.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-700.css'
import '../tokens/tokens.css'
import '../components/components.css'
import './playground.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
