import React, { useEffect, useState } from 'react';
import { api, newKey, qs } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { useApi, useDebounced } from '../hooks.js';
import { useToast } from '../ui/Toast.jsx';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Field,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Textarea,
} from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';

const EMPTY = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  taxId: '',
  note: '',
};

export default function Suppliers() {
  const { t, fmt } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 320);
  const list = useApi(`/suppliers${qs({ search: debounced })}`);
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
            name: editing.name || '',
            contactPerson: editing.contact_person || '',
            phone: editing.phone || '',
            email: editing.email || '',
            address: editing.address || '',
            taxId: editing.tax_id || '',
            note: editing.note || '',
          }
    );
  }, [editing]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        taxId: form.taxId.trim() || null,
        note: form.note.trim() || null,
      };
      if (editing?.fresh) {
        await api.post('/suppliers', payload, { idempotencyKey: newKey() });
      } else {
        await api.patch(`/suppliers/${editing.id}`, payload, { idempotencyKey: newKey() });
      }
      toast.success(t('sup.saved'));
      setEditing(null);
      list.reload();
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.del(`/suppliers/${deleting.id}`);
      toast.success(t('sup.deleted'));
      setDeleting(null);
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
          <small>{row.contact_person || row.tax_id || '—'}</small>
        </div>
      ),
    },
    { key: 'phone', label: t('label.phone'), render: (row) => row.phone || <span className="cell-muted">—</span> },
    { key: 'email', label: t('label.email'), render: (row) => row.email || <span className="cell-muted">—</span> },
    {
      key: 'order_count',
      label: t('sup.orders'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.number(row.order_count)}</span>,
    },
    {
      key: 'purchased_total',
      label: t('sup.purchased'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.money(row.purchased_total)}</span>,
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      width: 96,
      render: (row) =>
        can('suppliers.write') ? (
          <div className="chip-row" style={{ justifyContent: 'flex-end' }}>
            <IconButton icon="edit" label={t('action.edit')} size="sm" onClick={() => setEditing(row)} />
            <IconButton
              icon="trash"
              label={t('action.delete')}
              size="sm"
              variant="danger-ghost"
              onClick={() => setDeleting(row)}
            />
          </div>
        ) : null,
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title={t('sup.title')}
        subtitle={t('sup.subtitle')}
        actions={
          can('suppliers.write') ? (
            <Button variant="primary" icon="plus" onClick={() => setEditing({ fresh: true })}>
              {t('sup.add')}
            </Button>
          ) : null
        }
      />

      <Card>
        <div className="toolbar" style={{ marginBottom: 16 }}>
          <div className="search-field">
            <Icon name="search" size={16} />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('action.search')}
              aria-label={t('action.search')}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={list.data?.items}
          loading={list.loading}
          empty={t('sup.empty')}
          minWidth={760}
        />
      </Card>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.fresh ? t('sup.add') : t('action.edit')}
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
          <Field label={t('label.name')} required error={errors.name}>
            <Input value={form.name} onChange={set('name')} required autoFocus />
          </Field>
          <div className="form-row">
            <Field label={t('label.contact')} error={errors.contactPerson}>
              <Input value={form.contactPerson} onChange={set('contactPerson')} />
            </Field>
            <Field label={t('label.phone')} error={errors.phone}>
              <Input value={form.phone} onChange={set('phone')} inputMode="tel" />
            </Field>
          </div>
          <div className="form-row">
            <Field label={t('label.email')} error={errors.email}>
              <Input value={form.email} onChange={set('email')} type="email" />
            </Field>
            <Field label={t('sup.taxId')} error={errors.taxId}>
              <Input value={form.taxId} onChange={set('taxId')} />
            </Field>
          </div>
          <Field label={t('label.address')} error={errors.address}>
            <Input value={form.address} onChange={set('address')} />
          </Field>
          <Field label={t('label.note')} hint={t('label.optional')}>
            <Textarea value={form.note} onChange={set('note')} />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('action.delete')}
        message={t('sup.deleteConfirm', { name: deleting?.name || '' })}
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
