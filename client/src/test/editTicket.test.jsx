import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ticketsApi } from '../api';
import TicketDetailPage from '../pages/TicketDetailPage';

vi.mock('../api', () => ({
  ticketsApi: { get: vi.fn(), update: vi.fn() },
  usersApi: { list: vi.fn().mockResolvedValue([]) },
}));

const ticket = (overrides = {}) => ({
  id: 't1',
  ticketNo: 'CF-0001',
  title: 'Projector not working',
  description: 'The projector in LH-204 does not turn on.',
  category: 'electrical',
  priority: 'medium',
  status: 'open',
  location: { building: 'Block A', room: 'LH-204' },
  reporter: { id: 'u1', name: 'Ananya' },
  assignee: null,
  createdAt: '2026-12-17T05:00:00Z',
  dueAt: '2026-12-20T05:00:00Z',
  comments: [],
  history: [],
  permissions: {
    canEdit: true,
    canComment: true,
    canAssign: false,
    canChangePriority: false,
    canDelete: true,
    transitions: [],
  },
  ...overrides,
});

const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={['/tickets/t1']}>
      <Routes>
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => vi.clearAllMocks());

describe('editing a ticket', () => {
  test('no Edit button when the server says the user cannot edit', async () => {
    ticketsApi.get.mockResolvedValue(
      ticket({ status: 'assigned', permissions: { ...ticket().permissions, canEdit: false } })
    );
    renderDetail();
    await screen.findByRole('heading', { name: 'Projector not working' });
    expect(screen.queryByRole('button', { name: 'Edit ticket' })).not.toBeInTheDocument();
  });

  test('reporter edits an open ticket and sees the saved result', async () => {
    const user = userEvent.setup();
    ticketsApi.get.mockResolvedValue(ticket());
    ticketsApi.update.mockImplementation(async (id, values) => ticket(values));
    renderDetail();

    await user.click(await screen.findByRole('button', { name: 'Edit ticket' }));
    const title = screen.getByLabelText(/what’s wrong/i);
    expect(title).toHaveValue('Projector not working'); // pre-filled

    await user.clear(title);
    await user.type(title, 'Projector and speakers dead');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(ticketsApi.update).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({ title: 'Projector and speakers dead', category: 'electrical' })
    );
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Projector and speakers dead' })
    ).toBeInTheDocument();
  });

  test('invalid edits are caught before calling the API', async () => {
    const user = userEvent.setup();
    ticketsApi.get.mockResolvedValue(ticket());
    renderDetail();

    await user.click(await screen.findByRole('button', { name: 'Edit ticket' }));
    await user.clear(screen.getByLabelText(/what’s wrong/i));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText(/at least 5 characters/i)).toBeInTheDocument();
    expect(ticketsApi.update).not.toHaveBeenCalled();
  });
});
