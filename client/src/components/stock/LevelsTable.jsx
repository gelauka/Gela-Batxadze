import React, { useState } from 'react';
import { qs } from '../../api.js';
import { useI18n } from '../../i18n.jsx';
import { useApi, useDebounced } from '../../hooks.js';
import { Card, DataTable, Input, Select } from '../../ui/index.jsx';
import Icon from '../../ui/icons.jsx';

export default function LevelsTable({ warehouses = [] }) {
  const { t, fmt } = useI18n();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 300);
  const [warehouseId, setWarehouseId] = useState('');
  const { data, loading } = useApi(`/stock${qs({ search: debounced, warehouseId })}`);

  const items = data?.items || [];
  const totalValue = items.reduce((sum, row) => sum + row.quantity * row.cost_price, 0);

  const columns = [
    {
      key: 'name',
      label: t('label.product'),
      render: (row) => (
        <div className="cell-stack">
          <strong>{row.name}</strong>
          <small>{row.sku}</small>
        </div>
      ),
    },
    { key: 'warehouse_name', label: t('label.warehouse') },
    {
      key: 'quantity',
      label: t('products.totalQty'),
      align: 'right',
      render: (row) => {
        const isLow = row.min_stock > 0 && row.quantity <= row.min_stock;
        return (
          <span className={`badge ${isLow ? 'badge-warning' : 'badge-neutral'}`}>
            {fmt.number(row.quantity)} {fmt.unit(row.unit)}
          </span>
        );
      },
    },
    {
      key: 'value',
      label: t('label.value'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.money(row.quantity * row.cost_price)}</span>,
    },
  ];

  return (
    <Card>
      <div className="toolbar" style={{ marginBottom: 16 }}>
        <div className="search-field">
          <Icon name="search" size={16} />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('products.searchPlaceholder')}
            aria-label={t('action.search')}
          />
        </div>
        <Select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} style={{ width: 190 }} aria-label={t('label.warehouse')}>
          <option value="">{t('label.all')}</option>
          {warehouses.map((warehouse) => (
            <option key={warehouse.id} value={warehouse.id}>
              {warehouse.name}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        columns={columns}
        rows={items}
        loading={loading}
        empty={t('stock.levelsEmpty')}
        minWidth={620}
      />

      <div className="summary-strip" style={{ marginTop: 14 }}>
        <span>{t('po.items')}: {fmt.number(items.length)}</span>
        <span>
          {t('stock.totalValue')}: {fmt.money(totalValue)}
        </span>
      </div>
    </Card>
  );
}
