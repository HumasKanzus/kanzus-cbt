// Testing-only preload. Adds process identity without changing application business logic.
import http from 'node:http';
const original = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (...args) {
  this.setHeader('X-Test-Server', process.env.TEST_SERVER_NONCE);
  return original.apply(this, args);
};
