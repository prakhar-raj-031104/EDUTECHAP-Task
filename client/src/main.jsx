import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ParentPage from './ParentPage.jsx';
import './style.css';

// A parent link looks like /r/<secret>. Everything else is the staff screen.
const token = window.location.pathname.match(/^\/r\/([a-f0-9]+)$/)?.[1];
createRoot(document.getElementById('root')).render(token ? <ParentPage token={token} /> : <App />);
