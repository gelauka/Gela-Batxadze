import React, { useState } from 'react';
import { qs } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { useApi, useDebounced } from '../hooks.js';
import { Button, Card, DataTable, Input, PageHeader, Pagination, Select } from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';
import { StatusBadge } from '../components/badges.jsx';
import PurchaseFormModal from '../components/PurchaseFormModal.jsx';
import PurchaseDetailModal from '../components/PurchaseDetailModal.jsx';

const STATUSES = ['draft', 'ordered', 'received', 'cancelled'];

export default function Purchases() {
  const { t, fmt } = useI18n();
  const { can } = useSession();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 320);
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState(null);

  const list = useApi(`/purchases${qs({ status, search: debounced, page, limit: 20 })}`);
  const suppliers = useApi('/suppliers');
  const warehouses = useApi('/warehouses');

  const columns = [
    {
      key: 'number',
      label: t('po.number'),
      render: (row) => (
        <div className="cell-stack">
          <strong>{row.number}</strong>
          <small>{fmt.date(row.created_at)}</small>
        </div>
      ),
    },
    { key: 'supplier_name', label: t('po.supplier') },
    { key: 'warehouse_name', label: t('label.warehouse') },
    { key: 'status', label: t('label.status'), render: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'item_count',
      label: t('po.items'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.number(row.item_count)}</span>,
    },
    {
      key: 'total',
      label: t('po.total'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.money(row.total)}</span>,
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title={t('po.title')}
        subtitle={t('po.subtitle')}
        actions={
          can('purchases.write') ? (
            <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
              {t('po.add')}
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
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={`${t('po.number')} / ${t('po.supplier')}`}
              aria-label={t('action.search')}
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            style={{ width: 170 }}
            aria-label={t('label.status')}
          >
            <option value="">{t('label.status')}: {t('label.all')}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`po.status.${value}`)}
              </option>
            ))}
          </Select>
        </div>

        <DataTable
          columns={columns}
          rows={list.data?.items}
          loading={list.loading}
          empty={t('po.empty')}
          onRowClick={(row) => setDetailId(row.id)}
          minWidth={760}
        />
        <Pagination page={page} total={list.data?.total || 0} limit={20} onChange={setPage} />
      </Card>

      <PurchaseFormModal
        open={creating}
        onClose={() => setCreating(false)}
        suppliers={suppliers.data?.items || []}
        warehouses={warehouses.data?.items || []}
        onSaved={list.reload}
      />

      <PurchaseDetailModal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        orderId={detailId}
        canWrite={can('purchases.write')}
        canReceive={can('purchases.receive')}
        onChanged={list.reload}
      />
    </div>
  );
}
