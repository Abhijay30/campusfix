import { useState } from 'react';
import { ticketsApi } from '../../api';
import { ROLES } from '../../constants';
import { formatDateTime, relativeTime } from '../../utils/format';
import { Alert, Avatar } from '../ui';

export default function Comments({ ticket, onChange }) {
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!body.trim()) {
      setError('Write something first');
      return;
    }
    setSending(true);
    setError('');
    try {
      onChange(await ticketsApi.comment(ticket.id, body.trim()));
      setBody('');
    } catch (err) {
      setError(err.fields?.body || err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="card">
      <h2>Discussion ({ticket.comments.length})</h2>
      {ticket.comments.length === 0 && <p className="muted">No messages yet.</p>}
      <ul className="comments">
        {ticket.comments.map((c) => (
          <li key={c.id} className="comment">
            <Avatar name={c.author?.name || '?'} size="sm" />
            <div>
              <div className="comment-head">
                <strong>{c.author?.name || 'Deleted user'}</strong>
                <span className="role-tag">{ROLES[c.author?.role]}</span>
                <time dateTime={c.createdAt} title={formatDateTime(c.createdAt)}>
                  {relativeTime(c.createdAt)}
                </time>
              </div>
              <p>{c.body}</p>
            </div>
          </li>
        ))}
      </ul>

      {ticket.permissions.canComment ? (
        <form onSubmit={onSubmit} className="comment-form">
          <Alert>{error}</Alert>
          <label htmlFor="comment" className="sr-only">
            Add a message
          </label>
          <textarea
            id="comment"
            rows={2}
            maxLength={1000}
            placeholder="Add an update or ask a question…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <button className="btn btn-primary btn-sm" disabled={sending}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      ) : (
        <p className="muted small">This ticket is closed for discussion.</p>
      )}
    </section>
  );
}
