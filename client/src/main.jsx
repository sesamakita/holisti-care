import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { UiDialogProvider } from './components/UiDialogProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <UiDialogProvider>
      <App />
    </UiDialogProvider>
  </StrictMode>,
)
