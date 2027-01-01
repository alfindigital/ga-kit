import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import UTMBuilder from '../UTMBuilder';
import QRGenerator from '../QRGenerator';
import YTFinder from '../YTFinder';

vi.mock('@/hooks/usePageLoading', () => ({ usePageLoading: () => false }));
vi.mock('@/contexts/ShortcutsContext', () => ({ useShortcutAction: () => {} }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => ({ t: (key: string) => key, language: 'en' }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: () => {} }) }));
vi.mock('@/hooks/useUsageStats', () => ({ useUsageStats: () => ({ incrementStat: () => {} }) }));
vi.mock('@/hooks/useClipboard', () => ({ useClipboard: () => ({ copy: () => {}, copied: false }) }));
vi.mock('@/hooks/useExport', () => ({ useExport: () => ({ exportCsv: () => {}, exportTxt: () => {} }) }));
vi.mock('@/hooks/useUrlHistory', () => ({ useUrlHistory: () => ({ history: [], addToHistory: () => {}, filters: {}, setFilters: () => {} }) }));
vi.mock('qrcode', () => ({ toDataURL: async () => 'data:image/png;base64,test' }));

let root: Root;
let container: HTMLDivElement;
let location: ReturnType<typeof useLocation>;
let navigate: ReturnType<typeof useNavigate>;
function Probe() { location = useLocation(); navigate = useNavigate(); return null; }
async function mount(entry: string | { pathname: string; state: unknown }) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(
    <MemoryRouter initialEntries={[entry]}>
      <Probe />
      <Routes>
        <Route path="/utm-builder" element={<UTMBuilder />} />
        <Route path="/qr-generator" element={<QRGenerator />} />
        <Route path="/yt-finder" element={<YTFinder />} />
      </Routes>
    </MemoryRouter>
  ));
}
function value(placeholder: string) {
  return container.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`)!.value;
}
const utmItem = {
  toolType: 'utm', url: 'https://example.com/?region_id=5&utm_source=google&utm_campaign=sale&utm_term={keyword}&utm_content=hero#top',
  originalUrl: 'https://example.com/?region_id=5#top', metadata: { medium: 'cpc' },
};
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  if (root) act(() => root.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

describe('tool URL and history loading', () => {
  it.each(['url', 'preload'])('consumes ?%s once and restores UTM fields before samples', async key => {
    localStorage.setItem('utm-use-sample', 'true');
    await mount(`/utm-builder?${key}=${encodeURIComponent(utmItem.url)}&keep=yes`);
    expect(value('https://example.com/page')).toBe('https://example.com/?region_id=5#top');
    expect(value('summer_sale')).toBe('sale');
    expect(value('keyword')).toBe('{keyword}');
    expect(value('logolink')).toBe('hero');
    expect(location.search).toBe('?keep=yes');
  });
  it('restores UTM history and consumes only the history item', async () => {
    await mount({ pathname: '/utm-builder', state: { historyItem: utmItem, keep: true } });
    expect(value('https://example.com/page')).toBe(utmItem.originalUrl);
    expect(value('cpc, email')).toBe('cpc');
    expect(value('logolink')).toBe('hero');
    expect(location.state).toEqual({ keep: true });
  });
  it('QR consumes content and handles same-page history navigation', async () => {
    await mount('/qr-generator?content=first&keep=yes');
    expect(value('https://example.com')).toBe('first');
    expect(location.search).toBe('?keep=yes');
    await act(async () => navigate('/qr-generator', { state: { historyItem: { toolType: 'qr', url: 'fallback', metadata: { qrContent: 'loaded text' } }, keep: true } }));
    expect(value('https://example.com')).toBe('loaded text');
    expect(location.state).toEqual({ keep: true });
  });
  it('QR falls back to the history URL', async () => {
    await mount({ pathname: '/qr-generator', state: { historyItem: { toolType: 'qr', url: 'QR arbitrary text' } } });
    expect(value('https://example.com')).toBe('QR arbitrary text');
    expect(location.state.historyItem).toBeUndefined();
  });
  it('YT restores multiline history and clears navigation state and legacy preload', async () => {
    const urls = 'https://youtu.be/dQw4w9WgXcQ\nhttps://youtu.be/abcdefghijk';
    sessionStorage.setItem('yt-finder-preload', 'stale');
    await mount({ pathname: '/yt-finder', state: { historyItem: { toolType: 'yt-finder', originalUrl: urls, url: 'fallback' }, keep: true } });
    expect(container.querySelector('textarea')!.value).toBe(urls);
    expect(sessionStorage.getItem('yt-finder-preload')).toBeNull();
    expect(location.state).toEqual({ keep: true });
    await act(async () => navigate('/yt-finder', { state: { historyItem: { toolType: 'yt-finder', url: 'https://youtu.be/abcdefghijk' } } }));
    expect(container.querySelector('textarea')!.value).toBe('https://youtu.be/abcdefghijk');
  });
  it('YT consumes legacy session preload once', async () => {
    sessionStorage.setItem('yt-finder-preload', 'https://youtu.be/dQw4w9WgXcQ');
    await mount('/yt-finder');
    expect(container.querySelector('textarea')!.value).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(sessionStorage.getItem('yt-finder-preload')).toBeNull();
  });
});
