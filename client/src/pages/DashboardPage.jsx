import { Link } from 'react-router-dom';
import { ticketsApi } from '../api';
import TicketRow from '../components/TicketRow';
import { Alert, EmptyState, Spinner } from '../components/ui';
import useAuth from '../hooks/useAuth';
import useApi from '../hooks/useApi';
import { categoryLabel } from '../utils/format';

const COPY = {
  student: { recent: 'Your recent tickets', empty: 'You haven’t reported anything yet.' },
  staff: { recent: 'Your work queue', empty: 'Nothing is assigned to you right now.' },
  admin: { recent: 'Needs attention', empty: 'No tickets yet.' },
};

function StatCard({ label, value, tone, to }) {
  const body = (
    <>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </>
  );
  return to ? (
    <Link to={to} className={`stat stat-${tone}`}>
      {body}
    </Link>
  ) : (
    <div className={`stat stat-${tone}`}>{body}</div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const stats = useApi(() => ticketsApi.stats(), []);
  // Staff see their oldest-due work first; everyone else sees the newest.
  const recent = useApi(
    () =>
      ticketsApi.list(
        user.role === 'student'
          ? { limit: 5, sort: 'newest' }
          : { limit: 5, sort: 'due', active: 'true' }
      ),
    [user.role]
  );

  const copy = COPY[user.role];
  const s = stats.data;
  const maxCategory = Math.max(1, ...(s?.byCategory.map((c) => c.count) || [1]));

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Hi, {user.name.split(' ')[0]}</h1>
          <p className="muted">Here’s what’s happening with campus maintenance.</p>
        </div>
        {user.role !== 'staff' && (
          <Link to="/tickets/new" className="btn btn-primary">
            + Report an issue
          </Link>
        )}
      </header>

      {stats.error && <Alert onRetry={stats.reload}>{stats.error.message}</Alert>}
      {stats.loading && !s && <Spinner />}

      {s && (
        <>
          <section className="stats" aria-label="Ticket summary">
            <StatCard
              label="Waiting for action"
              value={s.byStatus.open + s.byStatus.assigned}
              tone="blue"
              to="/tickets?status=open"
            />
            <StatCard
              label="In progress"
              value={s.byStatus.in_progress}
              tone="amber"
              to="/tickets?status=in_progress"
            />
            <StatCard
              label="Resolved / closed"
              value={s.byStatus.resolved + s.byStatus.closed}
              tone="green"
              to="/tickets?status=resolved"
            />
            <StatCard label="Overdue" value={s.overdue} tone="red" to="/tickets?overdue=true" />
          </section>

          <div className="grid-2">
            <section className="card">
              <div className="card-head">
                <h2>{copy.recent}</h2>
                <Link to="/tickets">View all →</Link>
              </div>
              {recent.error && <Alert onRetry={recent.reload}>{recent.error.message}</Alert>}
              {recent.loading && !recent.data && <Spinner />}
              {recent.data &&
                (recent.data.items.length ? (
                  <ul className="ticket-list compact">
                    {recent.data.items.map((t) => (
                      <TicketRow key={t.id} ticket={t} showReporter={user.role !== 'student'} />
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="All clear">{copy.empty}</EmptyState>
                ))}
            </section>

            <section className="card">
              <div className="card-head">
                <h2>By category</h2>
                <span className="muted">{s.total} total</span>
              </div>
              {s.byCategory.length ? (
                <ul className="bars">
                  {s.byCategory.map(({ category, count }) => (
                    <li key={category}>
                      <span className="bar-label">{categoryLabel(category)}</span>
                      <span className="bar-track">
                        <span
                          className="bar-fill"
                          style={{ width: `${(count / maxCategory) * 100}%` }}
                        />
                      </span>
                      <span className="bar-count">{count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No data yet.</p>
              )}
              <div className="kpi">
                <span className="muted">Average time to resolve</span>
                <strong>{s.avgResolutionHours == null ? '—' : `${s.avgResolutionHours} h`}</strong>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
