import { afterEach, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('reports success only when the clipboard write succeeds', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => {}) } });
  await expect(copyTextToClipboard('12345')).resolves.toBe(true);
});

it('reports failure (never false success) when every copy path fails', async () => {
  vi.stubGlobal('navigator', {
    clipboard: { writeText: vi.fn(async () => { throw new Error('denied'); }) },
  });
  const area = { value: '', setAttribute: vi.fn(), select: vi.fn(), style: {} as Record<string, string> };
  vi.stubGlobal('document', {
    createElement: vi.fn(() => area),
    body: { appendChild: vi.fn(), removeChild: vi.fn() },
    execCommand: vi.fn(() => false),
  });
  await expect(copyTextToClipboard('12345')).resolves.toBe(false);
});

it('falls back to execCommand when the async clipboard is unavailable', async () => {
  vi.stubGlobal('navigator', {
    clipboard: { writeText: vi.fn(async () => { throw new Error('no async clipboard'); }) },
  });
  const area = { value: '', setAttribute: vi.fn(), select: vi.fn(), style: {} as Record<string, string> };
  vi.stubGlobal('document', {
    createElement: vi.fn(() => area),
    body: { appendChild: vi.fn(), removeChild: vi.fn() },
    execCommand: vi.fn(() => true),
  });
  await expect(copyTextToClipboard('12345')).resolves.toBe(true);
  expect(area.value).toBe('12345');
});
