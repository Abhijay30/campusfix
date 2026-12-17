import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ticketsApi } from '../api';
import Comments from '../components/ticket/Comments';
import TicketForm from '../components/ticket/TicketForm';
import TicketActions from '../components/ticket/TicketActions';
import Timeline from '../components/ticket/Timeline';
import {
  Alert,
  EmptyState,
  OverdueBadge,
  PriorityBadge,
  Spinner,
  StatusBadge,
} from '../components/ui';
import useApi from '../hooks/useApi';
import { categoryLabel, formatDateTime, formatLocation, relativeTime } from '../utils/format';

const STEPS = ['open', 'assigned', 'in_progress', 'resolved', 'closed'];

function Progress({ status }) {
  const current = STEPS.indexOf(status);
  return (
    <ol className="progress" aria-label="Progress">
      {['Reported', 'Assigned', 'In progress', 'Resolved', 'Closed'].map((label, i) => (
        <li key={label} className={i < current ? 'done' : i === current ? 'current' : ''}>
          {label}
        </li>
      ))}
    </ol>
  );
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: ticket, error, loading, reload, setData } = useApi(() => ticketsApi.get(id), [id]);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  if (loading && !ticket) return <Spinner />;
  if (error?.status === 404 || error?.status === 400) {
    return (
      <div className="page">
        <EmptyState
          title="Ticket not found"
          action={
            <Link to="/tickets" className="btn btn-primary">
              Back to tickets
            </Link>
          }
        >
          It may have been withdrawn, or you don’t have access to it.
        </EmptyState>
      </div>
    );
  }
  if (error) {
    return (
      <div className="page">
        <Alert onRetry={reload}>{error.message}</Alert>
      </div>
    );
  }

  const details = [
    ['Category', categoryLabel(ticket.category)],
    ['Location', formatLocation(ticket.location)],
    ['Reported by', ticket.reporter?.name],
    ['Assigned to', ticket.assignee?.name || 'Not yet assigned'],
    ['Reported', `${formatDateTime(ticket.createdAt)} (${relativeTime(ticket.createdAt)})`],
    [
      ticket.resolvedAt ? 'Resolved' : 'Due by',
      ticket.resolvedAt
        ? formatDateTime(ticket.resolvedAt)
        : `${formatDateTime(ticket.dueAt)} (${relativeTime(ticket.dueAt)})`,
    ],
  ];

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <Link to="/tickets" className="back">
            ← Back to tickets
          </Link>
          <p className="ticket-no">{ticket.ticketNo}</p>
          <h1>{ticket.title}</h1>
          <div className="badges">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            {ticket.isOverdue && <OverdueBadge />}
          </div>
        </div>
        {ticket.permissions.canEdit && !editing && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setSaved(false);
              setEditing(true);
            }}
          >
            Edit ticket
          </button>
        )}
      </header>

      {saved && <Alert tone="success">Changes saved.</Alert>}

      {editing && (
        <section aria-label="Edit ticket">
          <TicketForm
            initialValues={{
              title: ticket.title,
              description: ticket.description,
              category: ticket.category,
              priority: ticket.priority,
              location: { building: ticket.location.building, room: ticket.location.room || '' },
            }}
            onSubmit={async (values) => {
              setData(await ticketsApi.update(ticket.id, values));
              setEditing(false);
              setSaved(true);
            }}
            submitLabel="Save changes"
            busyLabel="Saving…"
            cancel={
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            }
          />
        </section>
      )}

      {location.state?.created && !saved && !editing && (
        <Alert tone="success">
          Ticket {ticket.ticketNo} submitted. You’ll see updates here as it’s worked on.
        </Alert>
      )}

      <Progress status={ticket.status} />

      <div className="detail-grid">
        <div className="detail-main">
          <section className="card">
            <h2>Description</h2>
            <p className="description">{ticket.description}</p>
            {ticket.resolutionNote && (
              <div className="resolution">
                <strong>Resolution</strong>
                <p>{ticket.resolutionNote}</p>
              </div>
            )}
          </section>
          <Comments ticket={ticket} onChange={setData} />
        </div>

        <aside className="detail-side">
          <TicketActions
            ticket={ticket}
            onChange={setData}
            onDeleted={() => navigate('/tickets', { replace: true })}
          />
          <section className="card">
            <h2>Details</h2>
            <dl className="details">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <Timeline history={ticket.history} />
        </aside>
      </div>
    </div>
  );
}
