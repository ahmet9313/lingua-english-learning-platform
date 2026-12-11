// Server-sent events over a fetch stream. `closed` flips when the client goes away,
// so long AI loops can stop early instead of burning the user's API quota.
export function openSSE(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const state = { closed: false };
  // A comment line every 20 s keeps reverse proxies (nginx: 60 s idle limit by default)
  // from cutting the stream while a slow AI batch is still running.
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 20_000);
  res.on('close', () => {
    state.closed = true;
    clearInterval(heartbeat);
  });
  return {
    get closed() {
      return state.closed;
    },
    send(event) {
      if (!state.closed) res.write(`data: ${JSON.stringify(event)}\n\n`);
    },
    end() {
      clearInterval(heartbeat);
      if (!state.closed) res.end();
    },
  };
}
