import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ticketsApi } from '../api';
import TicketRow from '../components/TicketRow';
import { Alert, EmptyState, Pagination, Spinner } from '../components/ui';
import { CATEGORIES, PRIORITIES, SORTS, STATUSES } from '../constants';
import useAuth from '../hooks/useAuth';
import useApi from '../hooks/useApi';

const FILTER_KEYS = ['status', 'category', 'priority', 'overdue', 'q', 'sort', 'page'];

/**
 * Filters live in the URL (?status=open&page=2), so a filtered view can be
 * bookmarked or shared, and the browser back button restores it.
 */
export default function TicketsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']));
  const [search, setSearch] = useState(filters.q);

  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const { data, error, loading, reload } = useApi(
    () => ticketsApi.list(query),
    [params.toString()]
  );

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) =>
      value ? next.set(key, value) : next.delete(key)
    );
    if (!('page' in changes)) next.delete('page'); // any filter change goes back to page 1
    setParams(next);
  };

  // Debounce the search box so we don't hit the API on every keystroke.
  // The timer must call the *latest* `update`: one captured when the user started
  // typing would still hold the old URL and resurrect filters cleared since then.
  const latestUpdate = useRef(update);
  useLayoutEffect(() => {
    latestUpdate.current = update;
  });
  const searchTimer = useRef();
  useEffect(() => () => clearTimeout(searchTimer.current), []);
  const onSearch = (value) => {
    setSearch(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => latestUpdate.current({ q: value.trim() }), 350);
  };

  const hasFilters = FILTER_KEYS.some((k) => k !== 'sort' && k !== 'page' && filters[k]);
  const title = { student: 'My tickets', staff: 'My assignments', admin: 'All tickets' }[user.role];

  const select = (key, label, options) => (
    <label className="filter">
      <span>{label}</span>
      <select value={filters[key]} onChange={(e) => update({ [key]: e.target.value })}>
        <option value="">All</option>
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>{title}</h1>
          <p className="muted">
            {data ? `${data.total} ticket${data.total === 1 ? '' : 's'}` : ' '}
          </p>
        </div>
        {user.role !== 'staff' && (
          <Link to="/tickets/new" className="btn btn-primary">
            + Report an issue
          </Link>
        )}
      </header>

      <div className="filters card">
        <label className="filter filter-search">
          <span>Search</span>
          <input
            type="search"
            placeholder="Title, description, ticket no. or building"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
        </label>
        {select('status', 'Status', STATUSES)}
        {select('category', 'Category', CATEGORIES)}
        {select('priority', 'Priority', PRIORITIES)}
        <label className="filter">
          <span>Sort</span>
          <select
            value={filters.sort || 'newest'}
            onChange={(e) => update({ sort: e.target.value })}
          >
            {Object.entries(SORTS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label className="filter filter-check">
          <input
            type="checkbox"
            checked={filters.overdue === 'true'}
            onChange={(e) => update({ overdue: e.target.checked ? 'true' : '' })}
          />
          <span>Overdue only</span>
        </label>
        {hasFilters && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              clearTimeout(searchTimer.current);
              setSearch('');
              setParams({});
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {error && <Alert onRetry={reload}>{error.message}</Alert>}
      {loading && !data && <Spinner />}

      {data && (
        <section className={`card ${loading ? 'is-refreshing' : ''}`}>
          {data.items.length ? (
            <ul className="ticket-list">
              {data.items.map((t) => (
                <TicketRow key={t.id} ticket={t} showReporter={user.role !== 'student'} />
              ))}
            </ul>
          ) : (
            <EmptyState title={hasFilters ? 'No matching tickets' : 'No tickets yet'}>
              {hasFilters ? 'Try removing a filter.' : 'Reported issues will show up here.'}
            </EmptyState>
          )}
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            onChange={(page) => update({ page: String(page) })}
          />
        </section>
      )}
    </div>
  );
}
