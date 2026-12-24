import { afterEach } from 'vitest';

// A test that plays whole games keeps its worker busy. Between two tests the worker takes a breath and answers
// Vitest’s own messages. Without it Vitest gives up on a file that takes more than a minute on a busy computer
// (“Timeout calling onTaskUpdate”), although every test in it has passed.
const later = setImmediate; // The real one, also while a test has fake timers.
afterEach(() => new Promise<void>((done) => { later(done); }));
