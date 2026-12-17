import { Link, useNavigate } from 'react-router-dom';
import { ticketsApi } from '../api';
import TicketForm from '../components/ticket/TicketForm';

export default function NewTicketPage() {
  const navigate = useNavigate();

  const create = async (values) => {
    const ticket = await ticketsApi.create(values);
    navigate(`/tickets/${ticket.id}`, { state: { created: true } });
  };

  return (
    <div className="page page-narrow">
      <header className="page-header">
        <div>
          <Link to="/tickets" className="back">
            ← Back to tickets
          </Link>
          <h1>Report an issue</h1>
          <p className="muted">Be specific — it helps the technician bring the right tools.</p>
        </div>
      </header>

      <TicketForm
        onSubmit={create}
        submitLabel="Submit ticket"
        busyLabel="Submitting…"
        cancel={
          <Link to="/tickets" className="btn btn-ghost">
            Cancel
          </Link>
        }
      />
    </div>
  );
}
