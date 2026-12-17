import { useState } from 'react';
import { usersApi } from '../api';
import { Alert, Avatar, Field, Spinner } from '../components/ui';
import { CATEGORIES, ROLES } from '../constants';
import useApi from '../hooks/useApi';
import { validateAccount } from '../utils/validation';

const EMPTY = { name: '', email: '', password: '', role: 'staff', specialization: '' };

export default function TeamPage() {
  const users = useApi(() => usersApi.list(), []);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState({ tone: 'error', text: '' });
  const [saving, setSaving] = useState(false);

  const bind = (name) => ({
    id: `team-${name}`,
    value: form[name],
    onChange: (e) => {
      setForm((f) => ({ ...f, [name]: e.target.value }));
      setErrors((errs) => ({ ...errs, [name]: undefined }));
    },
  });

  const onSubmit = async (e) => {
    e.preventDefault();
    const clientErrors = validateAccount(form);
    setErrors(clientErrors);
    setMessage({ tone: 'error', text: '' });
    if (Object.keys(clientErrors).length) return;

    setSaving(true);
    try {
      const payload = {
        ...form,
        specialization: form.role === 'staff' && form.specialization ? form.specialization : null,
      };
      const created = await usersApi.create(payload);
      setForm(EMPTY);
      setMessage({
        tone: 'success',
        text: `${created.name} can now log in as ${ROLES[created.role].toLowerCase()}.`,
      });
      users.reload();
    } catch (err) {
      setErrors(err.fields || {});
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const groups = ['staff', 'admin', 'student'].map((role) => ({
    role,
    people: (users.data || []).filter((u) => u.role === role),
  }));

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Team</h1>
          <p className="muted">Maintenance staff, admins and registered students.</p>
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          {users.error && <Alert onRetry={users.reload}>{users.error.message}</Alert>}
          {users.loading && !users.data && <Spinner />}
          {users.data &&
            groups.map(({ role, people }) => (
              <section className="card" key={role}>
                <h2>
                  {ROLES[role]} ({people.length})
                </h2>
                <ul className="people">
                  {people.map((u) => (
                    <li key={u.id}>
                      <Avatar name={u.name} />
                      <div>
                        <strong>{u.name}</strong>
                        <span className="muted small">{u.email}</span>
                      </div>
                      {role === 'staff' && (
                        <div className="people-meta">
                          <span>{u.specialization ? CATEGORIES[u.specialization] : 'General'}</span>
                          <span className={u.activeTickets > 3 ? 'busy' : ''}>
                            {u.activeTickets} active
                          </span>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>

        <aside className="detail-side">
          <form className="card form" onSubmit={onSubmit} noValidate>
            <h2>Add a team member</h2>
            <Alert tone={message.tone}>{message.text}</Alert>
            <Field id="team-name" label="Name" error={errors.name}>
              <input {...bind('name')} />
            </Field>
            <Field id="team-email" label="Email" error={errors.email}>
              <input type="email" {...bind('email')} />
            </Field>
            <Field
              id="team-password"
              label="Temporary password"
              error={errors.password}
              hint="8+ characters with a letter and a number"
            >
              <input type="text" autoComplete="off" {...bind('password')} />
            </Field>
            <Field id="team-role" label="Role">
              <select {...bind('role')}>
                <option value="staff">Maintenance staff</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
            {form.role === 'staff' && (
              <Field id="team-specialization" label="Handles">
                <select {...bind('specialization')}>
                  <option value="">General / any</option>
                  {Object.entries(CATEGORIES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <button className="btn btn-primary btn-block" disabled={saving}>
              {saving ? 'Adding…' : 'Add member'}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
