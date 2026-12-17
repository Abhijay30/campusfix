import { PRIORITIES, STATUSES } from '../../constants';
import { formatDateTime } from '../../utils/format';

function describe(entry) {
  switch (entry.action) {
    case 'created':
      return 'reported the issue';
    case 'edited':
      return 'edited the ticket';
    case 'assigned':
      return entry.from
        ? `reassigned from ${entry.from} to ${entry.to}`
        : `assigned it to ${entry.to}`;
    case 'priority_changed':
      return `changed priority ${PRIORITIES[entry.from]} → ${PRIORITIES[entry.to]}`;
    case 'status_changed':
      return `moved it to ${STATUSES[entry.to]}`;
    default:
      return entry.action;
  }
}

export default function Timeline({ history }) {
  return (
    <section className="card">
      <h2>History</h2>
      <ol className="timeline">
        {history.map((h) => (
          <li key={h.id}>
            <span className={`timeline-dot dot-${h.to || 'x'}`} aria-hidden="true" />
            <div>
              <p>
                <strong>{h.by?.name || 'Someone'}</strong> {describe(h)}
              </p>
              {h.note && <p className="timeline-note">“{h.note}”</p>}
              <time dateTime={h.at}>{formatDateTime(h.at)}</time>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
