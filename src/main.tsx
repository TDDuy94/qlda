import { createRoot } from 'react-dom/client';
import './styles.css';
import { UiProvider } from './ui';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<UiProvider><App /></UiProvider>);
