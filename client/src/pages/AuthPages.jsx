import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Layout';
import { Alert, Field } from '../components/ui';
import useAuth from '../hooks/useAuth';
import { validateAccount } from '../utils/validation';

function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
        <p className="auth-footer">{footer}</p>
      </div>
      <aside className="auth-aside">
        <h2>Broken projector? Leaking tap? Dead Wi-Fi?</h2>
        <p>
          Report it in 30 seconds, see who is fixing it, and get told when it’s done — instead of
          chasing the maintenance office.
        </p>
        <ul>
          <li>Every issue gets a ticket number and a deadline based on urgency</li>
          <li>Admins route work to the right technician</li>
          <li>You confirm the fix — or reopen it</li>
        </ul>
      </aside>
    </div>
  );
}

function useFormState(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const bind = (name) => ({
    id: name,
    name,
    value: values[name],
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
    onChange: (e) => {
      setValues((v) => ({ ...v, [name]: e.target.value }));
      if (errors[name]) setErrors((errs) => ({ ...errs, [name]: undefined }));
    },
  });

  return { values, errors, setErrors, formError, setFormError, submitting, setSubmitting, bind };
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const form = useFormState({ email: '', password: '' });

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    form.setFormError('');
    form.setSubmitting(true);
    try {
      await login(form.values);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      form.setFormError(err.message);
      form.setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to report and track campus issues."
      footer={
        <>
          New here? <Link to="/register">Create a student account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <Alert>{form.formError}</Alert>
        <Field id="email" label="Email">
          <input type="email" autoComplete="email" required {...form.bind('email')} />
        </Field>
        <Field id="password" label="Password">
          <input
            type="password"
            autoComplete="current-password"
            required
            {...form.bind('password')}
          />
        </Field>
        <button className="btn btn-primary btn-block" disabled={form.submitting}>
          {form.submitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthCard>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const form = useFormState({ name: '', email: '', password: '' });

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    form.setFormError('');
    const errors = validateAccount(form.values);
    form.setErrors(errors);
    if (Object.keys(errors).length) return;

    form.setSubmitting(true);
    try {
      await register(form.values);
      navigate('/', { replace: true });
    } catch (err) {
      form.setErrors(err.fields || {});
      form.setFormError(err.message);
      form.setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Create your account"
      subtitle="Students can report issues anywhere on campus."
      footer={
        <>
          Already registered? <Link to="/login">Log in</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <Alert>{form.formError}</Alert>
        <Field id="name" label="Full name" error={form.errors.name}>
          <input autoComplete="name" {...form.bind('name')} />
        </Field>
        <Field id="email" label="College email" error={form.errors.email}>
          <input type="email" autoComplete="email" {...form.bind('email')} />
        </Field>
        <Field
          id="password"
          label="Password"
          error={form.errors.password}
          hint="At least 8 characters, with a letter and a number"
        >
          <input type="password" autoComplete="new-password" {...form.bind('password')} />
        </Field>
        <button className="btn btn-primary btn-block" disabled={form.submitting}>
          {form.submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthCard>
  );
}
