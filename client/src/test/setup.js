import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { vi } from 'vitest';

// Lazy-loaded pages need longer than the 1s default to appear the first time.
configure({ asyncUtilTimeout: 5000 });

// UI fixtures use the demo store; a developer's live .env.local must not
// turn unit tests into unintended requests to a real API.
vi.stubEnv('VITE_DEMO_MODE', 'true');

Object.defineProperty(window, 'matchMedia', { writable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
HTMLCanvasElement.prototype.getContext = () => null;
