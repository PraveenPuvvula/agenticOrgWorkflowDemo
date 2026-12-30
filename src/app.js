import { CounterService } from './services/counterService.js';

// Example: use a file inside the project's data folder.
const counterService = new CounterService('data/counters.json');

// Load persisted state at startup (fire-and-forget; errors are handled inside the class).
await counterService.load();

// Export for other modules / UI components.
export { counterService };
