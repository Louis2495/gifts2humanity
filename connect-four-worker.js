import { chooseColumn } from './connect-four-logic.js';

self.addEventListener('message', ({ data }) => {
  self.postMessage(chooseColumn(data.board, data.mode));
});
