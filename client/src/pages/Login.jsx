import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../session.jsx';
import { useI18n } from '../i18n.jsx';
import { Button, Field, Input } from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';

export default function Login() {
  const { user, login } = useSession();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to="/" replace />;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
      const target = location.state?.from && location.state.from !== '/login' ? location.state.from : '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message === 'err.network' ? t('err.network') : err.message || t('err.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <aside className="auth-aside">
        <div className="auth-brand">
          <span className="brand-mark brand-mark-lg">SF</span>
          <div>
            <strong>{t('app.name')}</strong>
            <small>{t('app.tagline')}</small>
          </div>
        </div>
        <div className="auth-copy">
          <h1>{t('login.title')}</h1>
          <p>{t('login.subtitle')}</p>
        </div>
        <ul className="auth-points">
          <li>
            <Icon name="layers" size={18} />
            <span>{t('nav.stock')} · {t('nav.warehouses')}</span>
          </li>
          <li>
            <Icon name="chart" size={18} />
            <span>{t('nav.reports')} · Excel / PDF</span>
          </li>
          <li>
            <Icon name="shield" size={18} />
            <span>{t('nav.audit')} · {t('nav.employees')}</span>
          </li>
        </ul>
        <span className="auth-glow" aria-hidden="true" />
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-lang">
            <button type="button" className={lang === 'ka' ? 'active' : ''} onClick={() => setLang('ka')}>
              ქართული
            </button>
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
              English
            </button>
          </div>
          <h2>{t('login.title')}</h2>
          <p className="auth-sub">{t('login.subtitle')}</p>
          <form onSubmit={submit} className="form-grid">
            <Field label={t('login.email')} required>
              <Input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@gela.ge"
                required
              />
            </Field>
            <Field label={t('login.password')} required>
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </Field>
            {error ? <p className="form-error">{error}</p> : null}
            <Button variant="primary" type="submit" loading={busy} className="btn-block">
              {t('login.submit')}
            </Button>
          </form>
          <p className="auth-hint">{t('login.hint')}</p>
        </div>
      </main>
    </div>
  );
}
