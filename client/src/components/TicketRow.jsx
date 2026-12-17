import { Link } from 'react-router-dom';
import { categoryLabel, formatLocation, relativeTime } from '../utils/format';
import { OverdueBadge, PriorityBadge, StatusBadge } from './ui';

export default function TicketRow({ ticket, showReporter = false }) {
  return (
    <li>
      <Link to={`/tickets/${ticket.id}`} className="ticket-row">
        <div className="ticket-row-main">
          <span className="ticket-no">{ticket.ticketNo}</span>
          <span className="ticket-title">{ticket.title}</span>
          <span className="ticket-meta">
            {categoryLabel(ticket.category)} · {formatLocation(ticket.location)}
            {showReporter && ticket.reporter && <> · by {ticket.reporter.name}</>}
            {' · '}
            {relativeTime(ticket.createdAt)}
          </span>
        </div>
        <div className="ticket-row-side">
          {ticket.isOverdue && <OverdueBadge />}
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
          <span className="ticket-assignee">
            {ticket.assignee ? ticket.assignee.name : 'Unassigned'}
          </span>
        </div>
      </Link>
    </li>
  );
}
