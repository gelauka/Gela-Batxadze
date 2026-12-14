import React, { useState } from 'react';
import { qs } from '../../api.js';
import { useI18n } from '../../i18n.jsx';
import { useApi, useDebounced } from '../../hooks.js';
import { Card, DataTable, Input, Pagination, Select } from '../../ui/index.jsx';
import Icon from '../../ui/icons.jsx';
import { MovementBadge } from '../badges.jsx';

const TYPES = ['in', 'out', 'adjust', 'transfer_in', 'transfer_out'];

const TYPE_LABEL = {
  in: 'stock.typeIn',
  out: 'stock.typeOut',
  adjust: 'stock.typeAdjust',
  transfer_in: 'stock.typeTransferIn',
  transfer_out: 'stock.typeTransferOut',
};

export default function HistoryTable({ warehouses = [] }) {
  const { t, fmt } = useI18n();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 300);
  const [type, setType] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const { data, loading } = useApi(
    `/stock/movements${qs({
      search: debounced,
      type,
      warehouseId,
      from: from ? `${from}T00:00:00.000Z` : '',
      to: to ? `${to}T23:59:59.999Z` : '',
      page,
      limit: 25,
    })}`
  );

  const columns = [
    {
      key: 'created_at',
      label: t('label.date'),
      render: (row) => <span className="cell-muted">{fmt.dateTime(row.created_at)}</span>,
    },
    { key: 'type', label: t('stock.type'), render: (row) => <MovementBadge type={row.type} /> },
    {
      key: 'product_name',
      label: t('label.product'),
      render: (row) => (
        <div className="cell-stack">
          <strong>{row.product_name}</strong>
          <small>{row.sku}</small>
        </div>
      ),
    },
    { key: 'warehouse_name', label: t('label.warehouse') },
    {
      key: 'quantity',
      label: t('label.quantity'),
      align: 'right',
      render: (row) => (
        <span className="cell-num" style={{ color: row.quantity > 0 ? '#0f9d76' : '#d92d20', fontWeight: 600 }}>
          {row.quantity > 0 ? '+' : ''}
          {fmt.number(row.quantity)}
        </span>
      ),
    },
    { key: 'user_name', label: t('label.user'), render: (row) => row.user_name || <span className="cell-muted">—</span> },
    { key: 'reference', label: t('label.reference'), render: (row) => row.reference || <span className="cell-muted">—</span> },
  ];

  return (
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
            placeholder={t('products.searchPlaceholder')}
            aria-label={t('action.search')}
          />
        </div>
        <Select
          value={type}
          onChange={(event) => {
            setType(event.target.value);
            setPage(1);
          }}
          style={{ width: 150 }}
          aria-label={t('stock.type')}
        >
          <option value="">{t('stock.type')}: {t('label.all')}</option>
          {TYPES.map((value) => (
            <option key={value} value={value}>
              {t(TYPE_LABEL[value])}
            </option>
          ))}
        </Select>
        <Select
          value={warehouseId}
          onChange={(event) => {
            setWarehouseId(event.target.value);
            setPage(1);
          }}
          style={{ width: 170 }}
          aria-label={t('label.warehouse')}
        >
          <option value="">{t('label.all')}</option>
          {warehouses.map((warehouse) => (
            <option key={warehouse.id} value={warehouse.id}>
              {warehouse.name}
            </option>
          ))}
        </Select>
        <Input
          type="date"
          value={from}
          onChange={(event) => {
            setFrom(event.target.value);
            setPage(1);
          }}
          style={{ width: 150 }}
          aria-label={t('label.from')}
        />
        <Input
          type="date"
          value={to}
          onChange={(event) => {
            setTo(event.target.value);
            setPage(1);
          }}
          style={{ width: 150 }}
          aria-label={t('label.to')}
        />
      </div>

      <DataTable
        columns={columns}
        rows={data?.items}
        loading={loading}
        empty={t('stock.movementsEmpty')}
        minWidth={900}
      />
      <Pagination page={page} total={data?.total || 0} limit={25} onChange={setPage} />
    </Card>
  );
}
