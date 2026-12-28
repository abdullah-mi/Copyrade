import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { PhotoFileCheck } from './PhotoFileCheck'

const showPhotoCheck = new URLSearchParams(location.search).get('photo-check') === '1'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showPhotoCheck ? <PhotoFileCheck /> : <App />}
  </StrictMode>,
)
