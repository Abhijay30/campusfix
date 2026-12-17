import { useState } from 'react';
import { CATEGORIES, PRIORITIES, PRIORITY_HINTS } from '../../constants';
import { validateTicket } from '../../utils/validation';
import { Alert, Field } from '../ui';

const EMPTY_TICKET = {
  title: '',
  description: '',
  category: '',
  priority: 'medium',
  location: { building: '', room: '' },
};

/**
 * The ticket fields form, shared by "Report an issue" and "Edit ticket".
 * `onSubmit(values)` should return a promise; if it rejects with an
 * ApiRequestError, the server's field errors are shown next to the inputs.
 */
export default function TicketForm({
  initialValues = EMPTY_TICKET,
  onSubmit,
  submitLabel,
  busyLabel,
  cancel,
}) {
  const [form, setForm] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (path, value) => {
    setForm((f) =>
      path.startsWith('location.')
        ? { ...f, location: { ...f.location, [path.split('.')[1]]: value } }
        : { ...f, [path]: value }
    );
    if (errors[path]) setErrors((e) => ({ ...e, [path]: undefined }));
  };

  const input = (path) => ({
    id: path,
    value: path.startsWith('location.') ? form.location[path.split('.')[1]] : form[path],
    'aria-invalid': Boolean(errors[path]),
    'aria-describedby': errors[path] ? `${path}-error` : undefined,
    onChange: (e) => set(path, e.target.value),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const clientErrors = validateTicket(form);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSubmitting(true);
    try {
      await onSubmit(form);
    } catch (err) {
      setErrors(err.fields || {});
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="card form" onSubmit={handleSubmit} noValidate>
      <Alert>{formError}</Alert>

      <Field id="title" label="What’s wrong?" error={errors.title}>
        <input {...input('title')} placeholder="e.g. Projector not turning on" maxLength={120} />
      </Field>

      <div className="row-2">
        <Field id="category" label="Category" error={errors.category}>
          <select {...input('category')}>
            <option value="">Choose a category…</option>
            {Object.entries(CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id="priority"
          label="Urgency"
          hint={PRIORITY_HINTS[form.priority]}
          error={errors.priority}
        >
          <select {...input('priority')}>
            {Object.entries(PRIORITIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="row-2">
        <Field id="location.building" label="Building" error={errors['location.building']}>
          <input {...input('location.building')} placeholder="e.g. Academic Block A" />
        </Field>
        <Field id="location.room" label="Room / area (optional)" error={errors['location.room']}>
          <input {...input('location.room')} placeholder="e.g. LH-204, 2nd floor corridor" />
        </Field>
      </div>

      <Field
        id="description"
        label="Details"
        error={errors.description}
        hint={`${form.description.length}/2000 — when did it start, what have you noticed?`}
      >
        <textarea {...input('description')} rows={5} maxLength={2000} />
      </Field>

      <div className="form-actions">
        {cancel}
        <button className="btn btn-primary" disabled={submitting}>
          {submitting ? busyLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
