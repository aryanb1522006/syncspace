import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { HashRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { api } from '../api/resources.js';
import { oauthCallbackRoute } from '../api/providerConnection.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); window.history.replaceState({}, '', '/'); });
function show(url) {
  localStorage.setItem('syncspace-user', JSON.stringify({ id: 1, role: 'student', email: 'isha@northstar.edu', profileId: 1, profile: { id: 1, name: 'Isha' } }));
  localStorage.setItem('syncspace-token', 'demo-token-student');
  window.history.replaceState({}, '', url);
  const target = oauthCallbackRoute(window.location);
  if (target) window.history.replaceState({}, '', target);
  render(<HashRouter><AuthProvider><App /></AuthProvider></HashRouter>);
}

it('bridges the documented normal callback into HashRouter and sends the initiating browser proof once', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const exchange = vi.spyOn(api, 'githubExchange').mockResolvedValue({});
  sessionStorage.setItem(`syncspace-oauth:github:${id}`, JSON.stringify({ verifier: 'browser-proof', expiresAt: Date.now() + 60000 }));
  show(`/integrations/github/callback?code=fixture-code&state=fixture-state&requestId=${id}`);
  await waitFor(() => expect(exchange).toHaveBeenCalledExactlyOnceWith('fixture-code', 'fixture-state', 'browser-proof'));
  expect(await screen.findByRole('heading', { level: 1, name: 'Your profile' })).toBeVisible();
  expect(sessionStorage.getItem(`syncspace-oauth:github:${id}`)).toBeNull();
  expect(window.location.href).not.toContain('fixture-code');
});

it('does not exchange a callback from a different browser', async () => {
  const exchange = vi.spyOn(api, 'githubExchange');
  show('/#/integrations/github/callback?code=fixture-code&state=fixture-state&requestId=missing');
  expect(await screen.findByText('Start the connection again from your profile in this browser.')).toBeVisible();
  expect(exchange).not.toHaveBeenCalled();
});

it('returns to the profile with a retry when GitHub connects but the first scan fails', async () => {
  const id = '33333333-3333-4333-8333-333333333333';
  const github = { configured: true, connection: { username: 'student', profileUrl: 'https://github.com/student', status: 'active', lastSyncError: 'GitHub request failed (503)' } };
  const result = { github, linkedin: { connection: null }, skills: [], reviewIds: [], initialSyncFailed: true };
  vi.spyOn(api, 'githubExchange').mockResolvedValue(result);
  vi.spyOn(api, 'integrations').mockResolvedValue(result);
  sessionStorage.setItem(`syncspace-oauth:github:${id}`, JSON.stringify({ verifier: 'browser-proof', expiresAt: Date.now() + 60000 }));
  show(`/#/integrations/github/callback?code=fixture-code&state=fixture-state&requestId=${id}`);

  expect(await screen.findByText('GitHub connected. First sync failed. Use Sync now to retry.')).toBeVisible();
  expect(screen.getByText('Not synced yet')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Sync now' })).toBeEnabled();
});

it('completes the LinkedIn hash callback once and removes its code and browser proof', async () => {
  const id = '22222222-2222-4222-8222-222222222222';
  const exchange = vi.spyOn(api, 'linkedinExchange').mockResolvedValue({});
  sessionStorage.setItem(`syncspace-oauth:linkedin:${id}`, JSON.stringify({ verifier: 'linkedin-proof', expiresAt: Date.now() + 60000 }));
  show(`/integrations/linkedin/callback?code=linkedin-code&state=fixture-state&requestId=${id}`);
  await waitFor(() => expect(exchange).toHaveBeenCalledExactlyOnceWith('linkedin-code', 'fixture-state', 'linkedin-proof'));
  expect(await screen.findByRole('heading', { level: 1, name: 'Your profile' })).toBeVisible();
  expect(sessionStorage.getItem(`syncspace-oauth:linkedin:${id}`)).toBeNull();
  expect(window.location.href).not.toContain('linkedin-code');
});

it('keeps ordinary app routes and unrelated external-looking paths unchanged', () => {
  for (const pathname of ['/profile', '/', '/integrations/evil/callback', '//attacker.test']) expect(oauthCallbackRoute({ pathname, search: '?anything=1' })).toBeNull();
});
