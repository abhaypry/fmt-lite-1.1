import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { UpdatePrompt } from './update';
import '@fontsource-variable/inter';
import './styles.css';

// Windows style: the underlined Alt-key letters show only while Alt is held
const altOn = (on: boolean) => document.body.classList.toggle('alt-on', on);
window.addEventListener('keydown', e => { if (e.key === 'Alt') altOn(true); });
window.addEventListener('keyup', e => { if (e.key === 'Alt') altOn(false); });
window.addEventListener('blur', () => altOn(false));

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /><UpdatePrompt /></React.StrictMode>);
