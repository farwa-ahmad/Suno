import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './lib/install'; // first: Chrome may offer installing before React renders

createRoot(document.getElementById('root')!).render(<App />);

// Installable app (PWA): the service worker caches the app shell so it opens from the home screen.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
