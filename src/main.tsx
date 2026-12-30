import React from 'react';
import ReactDOM from 'react-dom/client';
import { HomebaseProvider } from './store/HomebaseContext';
import { App } from './App';
import './styles/app.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HomebaseProvider>
      <App />
    </HomebaseProvider>
  </React.StrictMode>
);
