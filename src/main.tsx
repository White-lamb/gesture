import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';
import { watchSafeArea } from './services/camera';

const unsubscribe = watchSafeArea();
if (unsubscribe && import.meta.hot) import.meta.hot.dispose(unsubscribe);

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
