// Answers at once, with correct prepared answers. Used instead of the API to measure the load generator
// itself, and with a fault to check that the generator notices slow, failed and wrong answers.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildBookings, expectedAnswer } from './dataset.ts';

export type Fault = 'none' | 'slow' | 'error' | 'wrong';
export interface StubOptions { size: number; fault: Fault }

export const SLOW_BY = 300;

process.once('disconnect', () => process.exit());
process.once('message', ({ size, fault }: StubOptions) => {
  const bookings = buildBookings(size);
  const answers = new Map<string, Buffer>();
  let count = 0;
  const server = http.createServer((request, response) => {
    const path = request.url!;
    if (!answers.has(path)) answers.set(path, Buffer.from(JSON.stringify(expectedAnswer(bookings, path))));
    const answer = () => response.setHeader('Content-Type', 'application/json').end(answers.get(path));
    const affected = ++count % 10 === 0; // every tenth answer
    if (affected && fault === 'slow') setTimeout(answer, SLOW_BY);
    else if (affected && fault === 'error') response.writeHead(500).end();
    // The data of another booking or search: valid JSON with status 200, as after mixed-up requests.
    else if (affected && fault === 'wrong') response.end(JSON.stringify(expectedAnswer(bookings, path.includes('?') ? '/booking/1' : '/booking?lastname=Last1')));
    else answer();
  });
  server.listen(0, '127.0.0.1', () => process.send!(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
});
