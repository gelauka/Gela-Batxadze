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
  EmptyState,
  Field,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Skeleton,
} from '../ui/index.jsx';

const EMPTY = { code: '', name: '', address: '', isDefault: false };

export default function Warehouses() {
  const { t, fmt } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const list = useApi('/warehouses');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);

  useEffect(() => {
    if (!editing) return;
    setErrors({});
    setForm(
      editing.fresh
        ? EMPTY
        : {
            code: editing.code || '',
            name: editing.name || '',
            address: editing.address || '',
            isDefault: Boolean(editing.is_default),
          }
    );
  }, [editing]);

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        address: form.address.trim() || null,
        isDefault: form.isDefault,
      };
      if (editing?.fresh) {
        await api.post('/warehouses', payload, { idempotencyKey: newKey() });
      } else {
        await api.patch(`/warehouses/${editing.id}`, payload, { idempotencyKey: newKey() });
      }
      toast.success(t('wh.saved'));
      setEditing(null);
      list.reload();
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const makeDefault = async (warehouse) => {
    try {
      await api.patch(`/warehouses/${warehouse.id}`, { isDefault: true }, { idempotencyKey: newKey() });
      toast.success(t('wh.saved'));
      list.reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.del(`/warehouses/${deleting.id}`);
      toast.success(t('wh.deleted'));
      setDeleting(null);
      list.reload();
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const items = list.data?.items || [];

  return (
    <div className="page">
      <PageHeader
        title={t('wh.title')}
        subtitle={t('wh.subtitle')}
        actions={
          can('warehouses.write') ? (
            <Button variant="primary" icon="plus" onClick={() => setEditing({ fresh: true })}>
              {t('wh.add')}
            </Button>
          ) : null
        }
      />

      {list.loading ? (
        <div className="grid-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index}>
              <Skeleton height={18} width="60%" />
              <div style={{ height: 12 }} />
              <Skeleton height={44} radius={10} />
            </Card>
          ))}
        </div>
      ) : items.length ? (
        <div className="grid-3">
          {items.map((warehouse) => (
            <Card key={warehouse.id} className="wh-card">
              <div className="wh-card-head">
                <div>
                  <div className="wh-card-code">{warehouse.code}</div>
                  <div className="wh-card-name">{warehouse.name}</div>
                  {warehouse.address ? <p className="cell-muted">{warehouse.address}</p> : null}
                </div>
                <div className="chip-row">
                  {warehouse.is_default ? <Badge tone="brand">{t('wh.default')}</Badge> : null}
                  {can('warehouses.write') ? (
                    <IconButton icon="edit" label={t('action.edit')} size="sm" onClick={() => setEditing(warehouse)} />
                  ) : null}
                </div>
              </div>

              <div className="wh-stats">
                <div className="wh-stat">
                  <small>{t('wh.products')}</small>
                  <strong>{fmt.number(warehouse.product_count)}</strong>
                </div>
                <div className="wh-stat">
                  <small>{t('wh.units')}</small>
                  <strong>{fmt.number(warehouse.total_quantity)}</strong>
                </div>
                <div className="wh-stat">
                  <small>{t('wh.value')}</small>
                  <strong>{fmt.money(warehouse.stock_value)}</strong>
                </div>
              </div>

              {can('warehouses.write') ? (
                <div className="chip-row">
                  {!warehouse.is_default ? (
                    <Button size="sm" onClick={() => makeDefault(warehouse)}>
                      {t('wh.makeDefault')}
                    </Button>
                  ) : null}
                  {!warehouse.is_default ? (
                    <Button size="sm" variant="danger-ghost" icon="trash" onClick={() => setDeleting(warehouse)}>
                      {t('action.delete')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon="warehouse" title={t('wh.empty')} />
        </Card>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.fresh ? t('wh.add') : t('action.edit')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={busy}>
              {t('action.cancel')}
            </Button>
            <Button variant="primary" onClick={submit} loading={busy}>
              {t('action.save')}
            </Button>
          </>
        }
      >
        <form className="form-grid" onSubmit={submit}>
          <div className="form-row">
            <Field label={t('label.code')} required error={errors.code}>
              <Input value={form.code} onChange={set('code')} placeholder="MAIN" required autoFocus />
            </Field>
            <Field label={t('label.name')} required error={errors.name}>
              <Input value={form.name} onChange={set('name')} required />
            </Field>
          </div>
          <Field label={t('label.address')} error={errors.address}>
            <Input value={form.address} onChange={set('address')} />
          </Field>
          <label className="checkbox">
            <input type="checkbox" checked={form.isDefault} onChange={set('isDefault')} />
            {t('wh.default')}
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('action.delete')}
        message={t('wh.deleteConfirm', { name: deleting?.name || '' })}
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
