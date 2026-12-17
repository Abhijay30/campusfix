import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ticketsApi } from '../api';
import { AuthContext } from '../context/auth-context';
import TicketsPage from '../pages/TicketsPage';

vi.mock('../api', () => ({
  ticketsApi: {
    list: vi.fn().mockResolvedValue({ items: [], page: 1, limit: 10, total: 0, totalPages: 1 }),
  },
}));

const renderAt = (url) =>
  render(
    <AuthContext.Provider value={{ user: { name: 'Admin', role: 'admin' } }}>
      <MemoryRouter initialEntries={[url]}>
        <TicketsPage />
      </MemoryRouter>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe('TicketsPage filters', () => {
  test('reads filters from the URL', async () => {
    renderAt('/tickets?status=open&category=plumbing');
    await screen.findByText('No matching tickets');
    expect(ticketsApi.list).toHaveBeenLastCalledWith({ status: 'open', category: 'plumbing' });
  });

  test('debounces search: one request after typing stops', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderAt('/tickets');
    await screen.findByText('No tickets yet');
    ticketsApi.list.mockClear();

    await user.type(screen.getByRole('searchbox'), 'wifi');
    expect(ticketsApi.list).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(ticketsApi.list).toHaveBeenCalledTimes(1);
    expect(ticketsApi.list).toHaveBeenLastCalledWith({ q: 'wifi' });
  });

  // Regression: the debounced search used a stale copy of the URL and brought
  // back filters the user had just cleared (found in end-to-end testing).
  test('searching right after "Clear filters" does not resurrect old filters', async () => {
    renderAt('/tickets?overdue=true');
    await screen.findByText('No matching tickets');

    // Both events in the same tick, before the router re-renders with the
    // cleared URL — exactly what a fast user (or Playwright) does.
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'leak' } });
    });
    await act(() => vi.advanceTimersByTimeAsync(400));

    expect(ticketsApi.list).toHaveBeenLastCalledWith({ q: 'leak' });
  });
});
