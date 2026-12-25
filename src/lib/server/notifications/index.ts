// The outbox, a shared helper: any module may add a message to it.
export { addMessage, addText, cleanUp, newestMessages } from './outbox.ts';
export { render, renderText, type MessageStore } from './templates.ts';
export { startOutbox } from './start.ts';
