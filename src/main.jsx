import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import PageErrorBoundary from './components/PageErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')).render(
  <PageErrorBoundary page="Aplikasi">
    <App />
  </PageErrorBoundary>
);
