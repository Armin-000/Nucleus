import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles.css';
const root = document.getElementById('react-root');
if (!root) throw new Error('Missing React root.');
createRoot(root).render(<App/>);
