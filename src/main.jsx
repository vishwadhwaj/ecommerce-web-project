import React from 'react';
import { createRoot } from 'react-dom/client';
import AuthGate from './components/AuthGate.jsx';
import './styles.css';
import './accessibility.css';
import './cart.css';
import './checkout.css';
import './auth.css';
import './admin.css';
import './profile.css';

createRoot(document.getElementById('root')).render(<React.StrictMode><AuthGate /></React.StrictMode>);
