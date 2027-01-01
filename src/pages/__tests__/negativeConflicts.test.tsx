import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { expect, it, vi } from 'vitest';
import NegativeKeywords from '../NegativeKeywords';

const { exportTxt } = vi.hoisted(() => ({ exportTxt: vi.fn() }));
vi.mock('@/hooks/usePageLoading', () => ({ usePageLoading: () => false }));
vi.mock('@/hooks/useClipboard', () => ({ useClipboard: () => ({ copy: vi.fn() }) }));
vi.mock('@/hooks/useExport', () => ({ useExport: () => ({ exportTxt, exportCsv: vi.fn() }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string, params?: Record<string, string | number>) => `${key}${params ? `:${JSON.stringify(params)}` : ''}` }),
}));

it('recomputes conflict advice and the report when the exported match type changes', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const conflictCount = () => {
    const heading = Array.from(container.querySelectorAll('h3')).find(element => element.textContent!.startsWith('neg.conflictsDetected'))!;
    return Number(heading.textContent!.match(/\((\d+)\)/)![1]);
  };
  try {
    act(() => root.render(<NegativeKeywords />));
    const negative = container.querySelector<HTMLTextAreaElement>('textarea[placeholder="neg.negPlaceholder"]')!;
    const positive = container.querySelector<HTMLTextAreaElement>('textarea[placeholder="neg.posPlaceholder"]')!;
    act(() => {
      negative.value = '[cheap shoes]';
      Simulate.change(negative);
      positive.value = '"buy cheap shoes online"';
      Simulate.change(positive);
    });
    expect(conflictCount()).toBe(1);
    act(() => container.querySelector<HTMLButtonElement>('#exact')!.click());
    expect(conflictCount()).toBe(0);
    act(() => container.querySelector<HTMLButtonElement>('#phrase')!.click());
    expect(conflictCount()).toBe(1);
    act(() => container.querySelector<HTMLButtonElement>('#broad')!.click());
    expect(conflictCount()).toBe(1);
    const reportButton = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'neg.exportReport')!;
    act(() => reportButton.click());
    const [report, name] = exportTxt.mock.calls[0];
    expect(name).toBe('negative-keywords-report');
    expect(report).toContain('cheap shoes');
    expect(report.some((line: string) => line.startsWith('[CAUTION] neg.conflictBroad:'))).toBe(true);
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});