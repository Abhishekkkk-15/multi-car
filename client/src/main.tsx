import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FIXED_TIMESTEP_SEC } from '@multi-car/shared';
import App from './App';
import './index.css';

// Sanity check proving the @multi-car/shared workspace package resolves
// correctly from the client (ARCHITECTURE.md §2).
console.info(`[multi-car] shared physics timestep: ${FIXED_TIMESTEP_SEC}s`);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
