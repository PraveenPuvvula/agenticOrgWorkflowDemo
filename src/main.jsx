import { createRoot } from 'react-dom/client';
import Counter from './components/Counter.jsx';

createRoot(document.getElementById('app')).render(
  <Counter initialValue={0} step={1} />
);