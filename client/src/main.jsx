import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { FeedbackHost } from './components/ui/feedback.jsx';
import { initI18n } from './i18n/index.js';
import { queryClient } from './lib/queryClient.js';
import { router } from './router.jsx';
import './styles/app.css';

await initI18n();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <FeedbackHost />
    </QueryClientProvider>
  </StrictMode>
);
