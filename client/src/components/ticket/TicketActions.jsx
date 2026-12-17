import { useState } from 'react';
import { ticketsApi, usersApi } from '../../api';
import { CATEGORIES, PRIORITIES } from '../../constants';
import useApi from '../../hooks/useApi';
import { Alert } from '../ui';

/**
 * Action panel. It renders only what the server says this user may do
 * (ticket.permissions), so the UI and the API can never disagree.
 */
export default function TicketActions({ ticket, onChange, onDeleted }) {
  const { permissions } = ticket;
  const [pending, setPending] = useState(null); // transition awaiting a note
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      const result = await fn();
      if (result) onChange(result);
      setPending(null);
      setNote('');
    } catch (err) {
      setError(err.fields?.note || err.message);
    } finally {
      setBusy(false);
    }
  };

  const doTransition = (t) => {
    if (t.noteRequired && pending?.to !== t.to) {
      setPending(t);
      setNote('');
      return;
    }
    run(() => ticketsApi.changeStatus(ticket.id, t.to, note.trim() || undefined));
  };

  const confirmDelete = () => {
    if (window.confirm(`Delete ${ticket.ticketNo}? This cannot be undone.`)) {
      run(async () => {
        await ticketsApi.remove(ticket.id);
        onDeleted();
      });
    }
  };

  const nothingToDo =
    !permissions.transitions.length &&
    !permissions.canAssign &&
    !permissions.canChangePriority &&
    !permissions.canDelete;

  return (
    <section className="card actions" aria-label="Actions">
      <h2>Actions</h2>
      <Alert>{error}</Alert>

      {nothingToDo && <p className="muted">No actions available for you on this ticket.</p>}

      {permissions.transitions.length > 0 && (
        <div className="action-buttons">
          {permissions.transitions.map((t) => (
            <button
              key={t.to}
              type="button"
              className={`btn ${t.action === 'reject' || t.action === 'reopen' ? 'btn-ghost' : 'btn-primary'}`}
              disabled={busy}
              onClick={() => doTransition(t)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {pending && (
        <form
          className="note-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!note.trim()) {
              setError('Please add a note for this action');
              return;
            }
            doTransition(pending);
          }}
        >
          <label htmlFor="action-note">
            {pending.action === 'resolve' && 'What did you do to fix it?'}
            {pending.action === 'reopen' && 'What is still wrong?'}
            {pending.action === 'reject' && 'Why is this ticket being rejected?'}
          </label>
          <textarea
            id="action-note"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoFocus
          />
          <div className="form-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button className="btn btn-primary btn-sm" disabled={busy}>
              {pending.label}
            </button>
          </div>
        </form>
      )}

      {permissions.canAssign && <AssignControl ticket={ticket} busy={busy} run={run} />}

      {permissions.canChangePriority && (
        <label className="inline-control">
          <span>Priority</span>
          <select
            value={ticket.priority}
            disabled={busy}
            onChange={(e) => run(() => ticketsApi.changePriority(ticket.id, e.target.value))}
          >
            {Object.entries(PRIORITIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}

      {permissions.canDelete && (
        <button
          type="button"
          className="btn btn-danger-ghost btn-sm"
          disabled={busy}
          onClick={confirmDelete}
        >
          {ticket.status === 'open' ? 'Withdraw ticket' : 'Delete ticket'}
        </button>
      )}
    </section>
  );
}

function AssignControl({ ticket, busy, run }) {
  const staff = useApi(() => usersApi.list('staff'), []);
  const [assigneeId, setAssigneeId] = useState('');

  // Suggest technicians whose specialisation matches, least busy first.
  const options = (staff.data || [])
    .filter((u) => u.id !== ticket.assignee?.id)
    .sort(
      (a, b) =>
        (b.specialization === ticket.category) - (a.specialization === ticket.category) ||
        a.activeTickets - b.activeTickets
    );

  return (
    <form
      className="inline-control"
      onSubmit={(e) => {
        e.preventDefault();
        if (assigneeId)
          run(() => ticketsApi.assign(ticket.id, assigneeId)).then(() => setAssigneeId(''));
      }}
    >
      <label htmlFor="assignee">{ticket.assignee ? 'Reassign to' : 'Assign to'}</label>
      <div className="inline-row">
        <select
          id="assignee"
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
          disabled={busy || staff.loading}
        >
          <option value="">{staff.loading ? 'Loading staff…' : 'Choose a technician…'}</option>
          {options.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
              {u.specialization ? ` — ${CATEGORIES[u.specialization]}` : ''} ({u.activeTickets}{' '}
              active)
              {u.specialization === ticket.category ? ' ★' : ''}
            </option>
          ))}
        </select>
        <button className="btn btn-primary btn-sm" disabled={busy || !assigneeId}>
          Assign
        </button>
      </div>
      {staff.error && <p className="field-error">{staff.error.message}</p>}
    </form>
  );
}
