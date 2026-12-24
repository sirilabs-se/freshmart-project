// The outbox, a shared helper: any module may add a message to it.
export { addMessage, cleanUp, newestMessages } from './outbox.ts';
export { render, type MessageStore } from './templates.ts';
export { startOutbox } from './start.ts';
