import React, { useEffect, useState } from 'react';
import { api, newKey } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { useApi } from '../hooks.js';
import { useToast } from '../ui/Toast.jsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Field,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../ui/index.jsx';

const ROLE_TONE = { admin: 'brand', manager: 'success', operator: 'neutral', viewer: 'neutral' };

const EMPTY = { name: '', email: '', password: '', role: 'viewer' };

export default function Employees() {
  const { t, fmt } = useI18n();
  const { can, user: me } = useSession();
  const toast = useToast();
  const list = useApi('/users');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const roles = list.data?.roles || ['admin', 'manager', 'operator', 'viewer'];
  const writable = can('users.write');

  useEffect(() => {
    if (creating) {
      setForm(EMPTY);
      setErrors({});
    }
  }, [creating]);

  useEffect(() => {
    if (editing) {
      setForm({
        name: editing.name,
        email: editing.email,
        role: editing.role,
        active: Boolean(editing.active),
        password: '',
      });
      setErrors({});
    }
  }, [editing]);

  useEffect(() => {
    if (resetting) setPassword('');
  }, [resetting]);

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api.post(
        '/users',
        {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
        },
        { idempotencyKey: newKey() }
      );
      toast.success(t('emp.saved'));
      setCreating(false);
      list.reload();
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const update = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api.patch(
        `/users/${editing.id}`,
        { name: form.name.trim(), role: form.role, active: Boolean(form.active) },
        { idempotencyKey: newKey() }
      );
      toast.success(t('emp.saved'));
      setEditing(null);
      list.reload();
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post(`/users/${resetting.id}/password`, { password }, { idempotencyKey: newKey() });
      toast.success(t('emp.passwordReset'));
      setResetting(null);
      list.reload();
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async () => {
    if (!deactivating) return;
    setBusy(true);
    try {
      await api.del(`/users/${deactivating.id}`);
      toast.success(t('emp.saved'));
      setDeactivating(null);
      list.reload();
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: t('label.name'),
      render: (row) => (
        <div className="cell-stack">
          <strong>{row.name}</strong>
          <small>{row.email}</small>
        </div>
      ),
    },
    {
      key: 'role',
      label: t('label.role'),
      render: (row) => <Badge tone={ROLE_TONE[row.role] || 'neutral'}>{t(`emp.role.${row.role}`)}</Badge>,
    },
    {
      key: 'active',
      label: t('label.status'),
      render: (row) => (
        <Badge tone={row.active ? 'success' : 'danger'}>{row.active ? t('label.active') : t('label.inactive')}</Badge>
      ),
    },
    {
      key: 'last_login_at',
      label: t('emp.lastLogin'),
      render: (row) => <span className="cell-muted">{row.last_login_at ? fmt.dateTime(row.last_login_at) : t('label.never')}</span>,
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      width: 130,
      render: (row) =>
        writable ? (
          <div className="chip-row" style={{ justifyContent: 'flex-end' }}>
            <IconButton icon="edit" label={t('action.edit')} size="sm" onClick={() => setEditing(row)} />
            <IconButton icon="lock" label={t('emp.resetPassword')} size="sm" onClick={() => setResetting(row)} />
            {row.id !== me?.id && row.active ? (
              <IconButton
                icon="trash"
                label={t('emp.deactivate')}
                size="sm"
                variant="danger-ghost"
                onClick={() => setDeactivating(row)}
              />
            ) : null}
          </div>
        ) : null,
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title={t('emp.title')}
        subtitle={t('emp.subtitle')}
        actions={
          writable ? (
            <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
              {t('emp.add')}
            </Button>
          ) : null
        }
      />

      <Card>
        <p className="cell-muted" style={{ marginBottom: 14 }}>
          {t('emp.roleHint')}
        </p>
        <DataTable
          columns={columns}
          rows={list.data?.items}
          loading={list.loading}
          empty={t('emp.empty')}
          minWidth={780}
        />
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title={t('emp.add')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)} disabled={busy}>
              {t('action.cancel')}
            </Button>
            <Button variant="primary" onClick={create} loading={busy}>
              {t('action.create')}
            </Button>
          </>
        }
      >
        <form className="form-grid" onSubmit={create}>
          <Field label={t('label.name')} required error={errors.name}>
            <Input value={form.name} onChange={set('name')} required autoFocus />
          </Field>
          <Field label={t('label.email')} required error={errors.email}>
            <Input type="email" value={form.email} onChange={set('email')} required />
          </Field>
          <div className="form-row">
            <Field label={t('label.password')} required error={errors.password} hint="8+">
              <Input type="password" value={form.password} onChange={set('password')} required autoComplete="new-password" />
            </Field>
            <Field label={t('label.role')} required error={errors.role}>
              <Select value={form.role} onChange={set('role')}>
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {t(`emp.role.${role}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <p className="cell-muted">{t('emp.roleHint')}</p>
        </form>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={t('action.edit')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={busy}>
              {t('action.cancel')}
            </Button>
            <Button variant="primary" onClick={update} loading={busy}>
              {t('action.save')}
            </Button>
          </>
        }
      >
        <form className="form-grid" onSubmit={update}>
          <Field label={t('label.name')} required error={errors.name}>
            <Input value={form.name} onChange={set('name')} required />
          </Field>
          <div className="form-row">
            <Field label={t('label.role')}>
              <Select value={form.role} onChange={set('role')}>
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {t(`emp.role.${role}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="checkbox" style={{ alignSelf: 'end', paddingBottom: 10 }}>
              <input type="checkbox" checked={Boolean(form.active)} onChange={set('active')} />
              {t('label.active')}
            </label>
          </div>
          <p className="cell-muted">{t('emp.roleHint')}</p>
        </form>
      </Modal>

      <Modal
        open={Boolean(resetting)}
        onClose={() => setResetting(null)}
        title={t('emp.resetPassword')}
        subtitle={resetting?.email}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetting(null)} disabled={busy}>
              {t('action.cancel')}
            </Button>
            <Button variant="primary" onClick={resetPassword} loading={busy}>
              {t('action.save')}
            </Button>
          </>
        }
      >
        <form className="form-grid" onSubmit={resetPassword}>
          <Field label={t('label.newPassword')} required hint="8+">
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              autoComplete="new-password"
              autoFocus
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivating)}
        title={t('emp.deactivate')}
        message={t('emp.deactivateConfirm', { name: deactivating?.name || '' })}
        busy={busy}
        onConfirm={deactivate}
        onClose={() => setDeactivating(null)}
      />
    </div>
  );
}
