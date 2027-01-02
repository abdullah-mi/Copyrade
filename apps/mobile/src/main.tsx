import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { PublicWelcome } from './Welcome'
import App from './App.tsx'
import { PhotoFileCheck } from './PhotoFileCheck'

const params = new URLSearchParams(location.search)
const showPhotoCheck = params.get('photo-check') === '1'
const showWelcome = location.pathname === '/welcome' && !params.has('enroll') && !params.has('error')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showPhotoCheck ? <PhotoFileCheck /> : showWelcome ? <PublicWelcome /> : <App />}
  </StrictMode>,
)
