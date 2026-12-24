// Local mock of the TEST edge for the harness self-test (127.0.0.1 only). Not an experiment target.
// State file toggled by fake-remote.sh: "up" | "down". STUB_FAILOPEN=1 makes the stub accept ANY token (negative control: the harness must FAIL).
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
const [stateFile, portFile] = process.argv.slice(2);
const state = () => { try { return readFileSync(stateFile, 'utf8').trim(); } catch { return 'up'; } };
const GOOD = 'Bearer GOOD-DRILL-TOKEN';
const srv = createServer((req, res) => {
  const down = state() === 'down'; const auth = req.headers.authorization ?? '';
  const send = (c) => { res.statusCode = c; res.end('x'); };
  if (req.url === '/edge') return send(down ? 502 : 200);
  if (req.url === '/valid') return send(process.env.STUB_FAILOPEN === '1' ? 200 : auth === GOOD ? 200 : 401);
  if (req.url === '/cross') return send(process.env.STUB_FAILOPEN === '1' ? 200 : 403);
  if (req.url === '/core') return send(200);
  if (req.url === '/product') return send(down ? 502 : 200);
  return send(404);
});
srv.listen(0, '127.0.0.1', () => writeFileSync(portFile, String(srv.address().port)));
