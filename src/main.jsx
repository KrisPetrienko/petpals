// Global styles first, so page styles (imported by the pages) can override them
import './styles/tokens.css';
import './styles/main.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { I18nProvider } from './i18n/I18nProvider.jsx';
import { ToastProvider } from './components/Toast.jsx';
import App from './App.jsx';
import { purgeOrphans } from './lib/deleteAccount.js';

// before anything reads them: requests of deleted accounts never stay on the home page or in providers' feeds
purgeOrphans();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
);
