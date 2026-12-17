import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ticketsApi } from '../api';
import TicketActions from '../components/ticket/TicketActions';
import { StatusBadge } from '../components/ui';
import NewTicketPage from '../pages/NewTicketPage';

vi.mock('../api', () => ({
  ticketsApi: { create: vi.fn(), changeStatus: vi.fn(), remove: vi.fn() },
  usersApi: { list: vi.fn().mockResolvedValue([]) },
}));

beforeEach(() => vi.clearAllMocks());

const baseTicket = {
  id: 't1',
  ticketNo: 'CF-0001',
  status: 'in_progress',
  priority: 'high',
  assignee: { id: 's1', name: 'Ravi' },
  permissions: {
    canComment: true,
    canAssign: false,
    canChangePriority: false,
    canDelete: false,
    transitions: [
      { to: 'resolved', action: 'resolve', label: 'Mark resolved', noteRequired: true },
    ],
  },
};

describe('StatusBadge', () => {
  test('shows a readable label', () => {
    render(<StatusBadge status="in_progress" />);
    expect(screen.getByText('In progress')).toHaveClass('status-in_progress');
  });
});

describe('TicketActions', () => {
  test('renders only the actions the server allows', () => {
    render(<TicketActions ticket={baseTicket} onChange={vi.fn()} onDeleted={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Mark resolved' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /withdraw|delete/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/assign/i)).not.toBeInTheDocument();
  });

  test('asks for a note before resolving, then sends it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    ticketsApi.changeStatus.mockResolvedValue({ ...baseTicket, status: 'resolved' });
    render(<TicketActions ticket={baseTicket} onChange={onChange} onDeleted={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Mark resolved' }));
    expect(ticketsApi.changeStatus).not.toHaveBeenCalled();

    // Submitting an empty note is blocked on the client.
    const buttons = screen.getAllByRole('button', { name: 'Mark resolved' });
    await user.click(buttons[buttons.length - 1]);
    expect(screen.getByRole('alert')).toHaveTextContent(/add a note/i);

    await user.type(screen.getByLabelText(/what did you do/i), 'Replaced fuse');
    await user.click(buttons[buttons.length - 1]);

    expect(ticketsApi.changeStatus).toHaveBeenCalledWith('t1', 'resolved', 'Replaced fuse');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ status: 'resolved' }));
  });

  test('shows the server error message if the action fails', async () => {
    const user = userEvent.setup();
    ticketsApi.changeStatus.mockRejectedValue(
      new Error('Only the assignee or admin can resolve this ticket')
    );
    const ticket = {
      ...baseTicket,
      permissions: {
        ...baseTicket.permissions,
        transitions: [{ to: 'in_progress', action: 'start', label: 'Start work' }],
      },
    };
    render(<TicketActions ticket={ticket} onChange={vi.fn()} onDeleted={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Start work' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the assignee');
  });
});

describe('NewTicketPage', () => {
  test('validates on the client and does not call the API with bad input', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NewTicketPage />
      </MemoryRouter>
    );
    await user.type(screen.getByLabelText(/what’s wrong/i), 'Hi');
    await user.click(screen.getByRole('button', { name: /submit ticket/i }));

    expect(screen.getByText(/at least 5 characters/i)).toBeInTheDocument();
    expect(
      screen.getByText(/choose a category/i, { selector: '.field-error' })
    ).toBeInTheDocument();
    expect(screen.getByText(/building is required/i)).toBeInTheDocument();
    expect(ticketsApi.create).not.toHaveBeenCalled();
  });

  test('shows field errors returned by the server', async () => {
    const user = userEvent.setup();
    const err = Object.assign(new Error('Validation failed'), {
      fields: { title: 'Title already used' },
    });
    ticketsApi.create.mockRejectedValue(err);
    render(
      <MemoryRouter>
        <NewTicketPage />
      </MemoryRouter>
    );
    await user.type(screen.getByLabelText(/what’s wrong/i), 'Projector broken');
    await user.selectOptions(screen.getByLabelText('Category'), 'electrical');
    await user.type(screen.getByLabelText('Building'), 'Block A');
    await user.type(screen.getByLabelText('Details'), 'It will not switch on at all');
    await user.click(screen.getByRole('button', { name: /submit ticket/i }));

    expect(await screen.findByText('Title already used')).toBeInTheDocument();
    expect(ticketsApi.create).toHaveBeenCalledTimes(1);
  });
});
