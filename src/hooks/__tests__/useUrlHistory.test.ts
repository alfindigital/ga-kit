import { createElement, act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUrlHistory, UrlHistoryItem } from '../useUrlHistory';

const item: UrlHistoryItem = {
  id: 'original', url: 'https://example.com/?utm_content=hero&region_id=5#top',
  originalUrl: 'https://example.com/?region_id=5#top', toolType: 'utm',
  name: '<hero> onload=javascript: prototype constructor', timestamp: 123, starred: true,
  tags: ['<hero>', 'onload='], metadata: { content: 'hero', campaign: '<sale> onload=javascript:' },
};
let root: Root;
let container: HTMLDivElement;
let history: ReturnType<typeof useUrlHistory>;
function Harness() { history = useUrlHistory(); return null; }
function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(createElement(Harness)));
}
function readBlob(blob: Blob): Promise<string> {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
}
async function importItems(items: unknown[]) {
  let pending: ReturnType<typeof history.importHistory>;
  const read = FileReader.prototype.readAsText;
  const loaded = new Promise<void>(resolve => {
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementationOnce(function(file) {
      this.addEventListener('loadend', () => resolve(), { once: true });
      read.call(this, file);
    });
  });
  await act(async () => {
    pending = history.importHistory(new File([JSON.stringify(items)], 'history.json', { type: 'application/json' }));
    // Observe rejection immediately; successful imports resolve after React flushes the updater.
    pending.catch(() => {});
    await loaded;
  });
  return pending!;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
});
afterEach(() => {
  if (root) act(() => root.unmount());
  container?.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('URL history import', () => {
  it('exports and imports utm_content, region_id, names, tags and metadata unchanged', async () => {
    localStorage.setItem('ga-toolkit-url-history', JSON.stringify([item]));
    mount();
    let blob: Blob;
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((value: Blob) => { blob = value; return 'blob:test'; }) });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    act(() => history.exportHistory());
    const exported = await readBlob(blob!);
    act(() => history.clearHistory());
    expect(await importItems(JSON.parse(exported))).toEqual({ added: 1, duplicates: 0 });
    expect(history.allHistory[0]).toEqual({ ...item, id: expect.any(String) });
    expect(JSON.parse(localStorage.getItem('ga-toolkit-url-history')!)[0].url).toBe(item.url);
  });
  it.each(['javascript:alert(1)', 'ftp://example.com', 'not a URL'])('rejects non-HTTP UTM URL %s', async url => {
    mount();
    await expect(importItems([{ ...item, url }])).rejects.toThrow('data validation failed');
    expect(history.allHistory).toEqual([]);
  });
  it('imports the scheme-less address that YT Finder exports', async () => {
    mount();
    await expect(importItems([{ ...item, url: 'youtu.be/abc123', originalUrl: 'youtu.be/abc123', toolType: 'yt-finder' }])).resolves.toEqual({ added: 1, duplicates: 0 });
  });

  it('accepts QR text unchanged', async () => {
    mount();
    expect(await importItems([{ ...item, toolType: 'qr', url: '<hello> onload=world', metadata: { qrContent: '<hello> onload=world' } }])).toEqual({ added: 1, duplicates: 0 });
    expect(history.allHistory[0].url).toBe('<hello> onload=world');
  });
  it.each(['javascript:alert(1)', ' java\tscript:alert(1)'])('rejects javascript QR content %s', async url => {
    mount();
    await expect(importItems([{ ...item, toolType: 'qr', url }])).rejects.toThrow('data validation failed');
  });
  it('still rejects unexpected properties', async () => {
    mount();
    await expect(importItems([{ ...item, constructor: {} }])).rejects.toThrow('data validation failed');
  });
});
