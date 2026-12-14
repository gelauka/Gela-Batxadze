import React, { useState } from 'react';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { useToast } from '../ui/Toast.jsx';
import { api } from '../api.js';
import { Button, Field, Input, Modal } from '../ui/index.jsx';

export default function ChangePasswordModal({ open, onClose, forced = false }) {
  const { t } = useI18n();
  const { refresh } = useSession();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    setCurrent('');
    setNext('');
    setRepeat('');
    setError('');
    onClose?.();
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (next.length < 8) {
      setError(t('label.newPassword') + ': 8+');
      return;
    }
    if (next !== repeat) {
      setError(t('pwd.mismatch'));
      return;
    }
    setBusy(true);
    try {
      await api.post('/auth/me/password', { currentPassword: current, newPassword: next });
      await refresh();
      toast.success(t('pwd.changed'));
      close();
    } catch (err) {
      setError(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={forced ? () => {} : close}
      title={t('pwd.title')}
      subtitle={forced ? t('pwd.mustChange') : undefined}
      size="sm"
      footer={
        <>
          {!forced ? (
            <Button variant="ghost" onClick={close} disabled={busy}>
              {t('action.cancel')}
            </Button>
          ) : null}
          <Button variant="primary" onClick={submit} loading={busy} type="submit" form="pwd-form">
            {t('action.save')}
          </Button>
        </>
      }
    >
      <form id="pwd-form" onSubmit={submit} className="form-grid">
        <Field label={t('label.currentPassword')} required>
          <Input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            required
          />
        </Field>
        <Field label={t('label.newPassword')} required hint="8+">
          <Input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            required
          />
        </Field>
        <Field label={t('pwd.confirm')} required>
          <Input
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={(event) => setRepeat(event.target.value)}
            required
          />
        </Field>
        {error ? <p className="form-error">{error}</p> : null}
      </form>
    </Modal>
  );
}
