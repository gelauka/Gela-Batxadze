import React, { useEffect, useMemo, useState } from 'react';
import { api, newKey, qs } from '../../api.js';
import { useI18n } from '../../i18n.jsx';
import { useApi } from '../../hooks.js';
import { useToast } from '../../ui/Toast.jsx';
import { Button, Card, EmptyState, Field, Input, Select, Skeleton } from '../../ui/index.jsx';
import ProductPicker from '../ProductPicker.jsx';

/** Inventory count: enter what is physically there, the delta becomes an adjustment. */
export default function StocktakeForm({ warehouses = [], onDone }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const defaultWarehouse = useMemo(
    () => warehouses.find((warehouse) => warehouse.is_default)?.id || warehouses[0]?.id || '',
    [warehouses]
  );
  const [warehouseId, setWarehouseId] = useState('');
  const [note, setNote] = useState('');
  const [counts, setCounts] = useState({});
  const [extra, setExtra] = useState([]);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(newKey());

  const selectedWarehouse = warehouseId || (defaultWarehouse ? String(defaultWarehouse) : '');
  const levels = useApi(selectedWarehouse ? `/stock${qs({ warehouseId: selectedWarehouse })}` : '');

  useEffect(() => {
    setCounts({});
    setExtra([]);
  }, [selectedWarehouse]);

  const rows = useMemo(() => {
    const base = (levels.data?.items || []).map((row) => ({
      productId: row.product_id,
      name: row.name,
      sku: row.sku,
      unit: row.unit,
      current: row.quantity,
    }));
    const known = new Set(base.map((row) => row.productId));
    const additions = extra
      .filter((product) => !known.has(product.id))
      .map((product) => ({
        productId: product.id,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
        current: 0,
      }));
    return [...base, ...additions];
  }, [levels.data, extra]);

  const changed = rows.filter((row) => {
    const value = counts[row.productId];
    return value !== undefined && value !== '' && Number(value) !== row.current;
  });

  const addProduct = (product) => setExtra((prev) => [...prev, product]);

  const submit = async () => {
    if (!selectedWarehouse) return;
    if (!changed.length) {
      toast.info(t('stock.emptyLines'));
      return;
    }
    setBusy(true);
    try {
      const result = await api.post(
        '/stock/stocktakes',
        {
          warehouseId: Number(selectedWarehouse),
          note: note || null,
          lines: changed.map((row) => ({ productId: row.productId, counted: Number(counts[row.productId]) })),
        },
        { idempotencyKey: key }
      );
      toast.success(`${t('stock.adjusted')} · ${result.adjusted}`);
      setCounts({});
      setNote('');
      setExtra([]);
      setKey(newKey());
      levels.reload();
      onDone?.();
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="form-grid">
        <div className="form-row">
          <Field label={t('label.warehouse')} required>
            <Select
              value={selectedWarehouse}
              onChange={(event) => setWarehouseId(event.target.value)}
              disabled={!warehouses.length}
            >
              <option value="">—</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('label.note')} hint={t('label.optional')}>
            <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder={t('stock.stocktakeHint')} />
          </Field>
        </div>

        <Field label={t('label.product')}>
          <ProductPicker onPick={addProduct} />
        </Field>

        {levels.loading ? (
          <div className="table-skeleton">
            <Skeleton height={16} />
            <Skeleton height={16} />
            <Skeleton height={16} />
          </div>
        ) : rows.length ? (
          <div className="table-wrap" style={{ margin: 0, padding: 0 }}>
            <table className="table" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th>{t('label.product')}</th>
                  <th style={{ textAlign: 'right' }}>{t('stock.balance')}</th>
                  <th style={{ textAlign: 'right', width: 130 }}>{t('stock.counted')}</th>
                  <th style={{ textAlign: 'right' }}>{t('stock.difference')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const value = counts[row.productId];
                  const diff = value === undefined || value === '' ? null : Number(value) - row.current;
                  return (
                    <tr key={row.productId}>
                      <td>
                        <div className="cell-stack">
                          <strong>{row.name}</strong>
                          <small>{row.sku}</small>
                        </div>
                      </td>
                      <td className="cell-num" style={{ textAlign: 'right' }}>
                        {fmt.number(row.current)} {fmt.unit(row.unit)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={value ?? ''}
                          placeholder={String(row.current)}
                          onChange={(event) =>
                            setCounts((prev) => ({ ...prev, [row.productId]: event.target.value }))
                          }
                          aria-label={`${t('stock.counted')} ${row.name}`}
                          style={{ textAlign: 'right' }}
                        />
                      </td>
                      <td className="cell-num" style={{ textAlign: 'right' }}>
                        {diff === null ? (
                          <span className="cell-muted">—</span>
                        ) : (
                          <span className={`badge ${diff === 0 ? 'badge-neutral' : diff > 0 ? 'badge-success' : 'badge-danger'}`}>
                            {diff > 0 ? '+' : ''}
                            {fmt.number(diff)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="layers" title={t('stock.noStockHere')} />
        )}

        <div className="summary-strip">
          <span>
            {t('stock.difference')}: {changed.length}
          </span>
          <Button variant="primary" icon="check" onClick={submit} loading={busy} disabled={!selectedWarehouse}>
            {t('stock.submitStocktake')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
