import { afterEach, expect, test, vi } from 'vitest';
import { io } from 'socket.io-client';

vi.mock('socket.io-client', () => ({ io: vi.fn(() => ({})) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

test.each([
  ['/api', '', window.location.origin],
  ['https://api.example.edu/api', '', 'https://api.example.edu'],
  ['https://api.example.edu/api', 'https://socket.example.edu', 'https://socket.example.edu']
])('opens the workspace connection at the expected origin for %s (override %s)', async (apiUrl, override, expected) => {
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', apiUrl);
  vi.stubEnv('VITE_SOCKET_URL', override);
  const { getSocket } = await import('../api/socket.js');

  await getSocket();

  expect(io).toHaveBeenCalledWith(expected, expect.objectContaining({ autoConnect: false }));
});
