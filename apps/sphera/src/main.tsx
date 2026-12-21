import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { I18nextProvider } from 'react-i18next'
import { SpheraAuthProvider } from './contexts/SpheraAuthContext'
import { initTheme } from './utils/theme'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/queryClient'
import App from './App'
import 'katex/dist/katex.min.css'
import './index.css'
import i18n from './i18n'

// Initialize user theme
initTheme()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <HelmetProvider>
          <BrowserRouter>
            <SpheraAuthProvider>
              <App />
            </SpheraAuthProvider>
          </BrowserRouter>
        </HelmetProvider>
      </I18nextProvider>
    </QueryClientProvider>
  </React.StrictMode>,
)
