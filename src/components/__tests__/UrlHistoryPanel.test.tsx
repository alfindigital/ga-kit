import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { UrlHistoryPanel } from '../UrlHistoryPanel';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toast, ToastProvider, ToastViewport } from '@/components/ui/toast';
import type { UrlHistoryItem } from '@/hooks/useUrlHistory';

const { copy, toast } = vi.hoisted(() => ({ copy: vi.fn(), toast: vi.fn() }));
vi.mock('@/hooks/useClipboard', () => ({ useClipboard: () => ({ copy }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const item: UrlHistoryItem = {
  id: 'middle', url: 'https://example.com/?utm_content=hero&region_id=5',
  originalUrl: 'https://example.com/', toolType: 'utm', name: 'Saved campaign',
  timestamp: 2000, starred: true, tags: ['sale', 'google'], metadata: { campaign: 'sale', content: 'hero' },
};
const items = [
  { ...item, id: 'first', name: 'Newer campaign', timestamp: 3000, url: 'https://example.com/first' },
  item,
  { ...item, id: 'last', name: 'Older campaign', timestamp: 1000, url: 'https://example.com/last' },
];
let root: Root;
let undoRoot: Root | undefined;
let container: HTMLDivElement;
let undoContainer: HTMLDivElement | undefined;
let onLoadUrl: Mock<(item: UrlHistoryItem) => void>;
const originalScrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  localStorage.clear();
  localStorage.setItem('ga-toolkit-url-history', JSON.stringify(items));
  onLoadUrl = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => { root.unmount(); undoRoot?.unmount(); });
  container.remove();
  undoContainer?.remove();
  undoRoot = undefined;
  undoContainer = undefined;
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalScrollIntoView) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScrollIntoView);
  else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
});

function mount(compact: boolean) {
  act(() => root.render(<TooltipProvider><UrlHistoryPanel compact={compact} onLoadUrl={onLoadUrl} /></TooltipProvider>));
}
function row(name = item.name): HTMLElement {
  const nameButton = Array.from(container.querySelectorAll('button')).find(button => button.textContent === name)!;
  return nameButton.closest('div.group') as HTMLElement;
}
function action(label: string, name = item.name): HTMLButtonElement {
  return row(name).querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
}
function stored(): UrlHistoryItem[] {
  return JSON.parse(localStorage.getItem('ga-toolkit-url-history')!);
}

describe.each([false, true])('URL history row actions (compact=%s)', compact => {
  it('stars the item without loading its tool', () => {
    mount(compact);
    act(() => action('histPanel.unstar').click());
    expect(onLoadUrl).not.toHaveBeenCalled();
    expect(stored().find(saved => saved.id === item.id)!.starred).toBe(false);
  });

  it('renames the item without loading from its name or input', () => {
    mount(compact);
    const nameButton = Array.from(row().querySelectorAll('button')).find(button => button.textContent === item.name)!;
    act(() => nameButton.click());
    expect(onLoadUrl).not.toHaveBeenCalled();
    const input = container.querySelector<HTMLInputElement>(`input[aria-label="${item.name}"]`)!;
    act(() => {
      input.click();
      input.value = 'Renamed campaign';
      Simulate.change(input);
    });
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(stored().find(saved => saved.id === item.id)!.name).toBe('Renamed campaign');
    expect(onLoadUrl).not.toHaveBeenCalled();
  });

  it('copies only the item URL without loading', () => {
    mount(compact);
    act(() => action('histPanel.copyUrl').click());
    expect(copy).toHaveBeenCalledExactlyOnceWith(item.url, 'histPanel.copyUrl');
    expect(onLoadUrl).not.toHaveBeenCalled();
  });

  it('loads once when the row is clicked', () => {
    mount(compact);
    act(() => row().querySelector('p')!.click());
    expect(onLoadUrl).toHaveBeenCalledExactlyOnceWith(item);
  });

  it('loads once from the load action, even when a row has keyboard focus', () => {
    mount(compact);
    const panel = container.querySelector<HTMLElement>('div[tabindex="0"]')!;
    act(() => panel.focus());
    act(() => panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
    const load = action('histPanel.load');
    act(() => load.focus());
    act(() => {
      load.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      load.click();
    });
    expect(onLoadUrl).toHaveBeenCalledExactlyOnceWith(item);
  });

  it('deletes without loading, and Undo restores the unchanged item in its place', () => {
    mount(compact);
    act(() => action('histPanel.delete').click());
    expect(onLoadUrl).not.toHaveBeenCalled();
    expect(stored()).toEqual([items[0], items[2]]);
    const deletionToast = toast.mock.calls.at(-1)![0];
    expect(deletionToast.action.props.children).toBe('common.undo');
    undoContainer = document.createElement('div');
    document.body.appendChild(undoContainer);
    undoRoot = createRoot(undoContainer);
    act(() => undoRoot!.render(<ToastProvider><Toast>{deletionToast.action}</Toast><ToastViewport /></ToastProvider>));
    const undo = Array.from(undoContainer.querySelectorAll('button')).find(button => button.textContent === 'common.undo')!;
    act(() => undo.click());
    expect(stored()).toEqual(items);
    expect(row().querySelector('p')!.textContent).toContain('https://example.com/');
    expect(onLoadUrl).not.toHaveBeenCalled();
  });
});