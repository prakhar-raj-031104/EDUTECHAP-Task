import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import ParentPage from './ParentPage.jsx';
import './style.css';

// A parent link looks like /r/<secret>. Everything else is the staff screen, which is loaded
// separately so that a parent's phone downloads only the small result page.
const App = lazy(() => import('./App.jsx'));
const token = window.location.pathname.match(/^\/r\/([a-f0-9]+)$/)?.[1];
createRoot(document.getElementById('root')).render(token ? <ParentPage token={token} /> : <Suspense fallback={null}><App /></Suspense>);
