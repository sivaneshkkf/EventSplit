import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { captureInstallPrompt } from './features/offline/installPrompt'
import './styles/index.css'
import { lockZoom } from './utils/lockZoom'

captureInstallPrompt()
lockZoom()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
