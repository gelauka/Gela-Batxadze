import React, { useEffect, useMemo, useState } from 'react';
import { api, newKey } from '../../api.js';
import { useI18n } from '../../i18n.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { Button, Card, Field, IconButton, Input, Select } from '../../ui/index.jsx';
import ProductPicker from '../ProductPicker.jsx';

export default function OperationForm({ mode, warehouses = [], onDone }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const isTransfer = mode === 'transfer';
  const defaultWarehouse = useMemo(
    () => warehouses.find((warehouse) => warehouse.is_default)?.id || warehouses[0]?.id || '',
    [warehouses]
  );

  const [warehouseId, setWarehouseId] = useState('');
  const [toWarehouseId, setToWarehouseId] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState([]);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(newKey());

  // Falls back to the primary warehouse until the list loads, so the select is
  // never left blank and a receipt cannot be filed against "no warehouse".
  const selectedWarehouse = warehouseId || (defaultWarehouse ? String(defaultWarehouse) : '');

  useEffect(() => {
    setLines([]);
    setReference('');
    setNote('');
    setKey(newKey());
  }, [mode]);

  const addProduct = (product) => {
    setLines((prev) => {
      const found = prev.find((line) => line.product.id === product.id);
      if (found) {
        return prev.map((line) =>
          line.product.id === product.id ? { ...line, quantity: Number(line.quantity || 0) + 1 } : line
        );
      }
      return [
        ...prev,
        {
          uid: `${product.id}-${Date.now()}`,
          product,
          quantity: 1,
          unitCost: mode === 'receive' ? product.cost_price || 0 : '',
        },
      ];
    });
  };

  const updateLine = (uid, patch) => {
    setLines((prev) => prev.map((line) => (line.uid === uid ? { ...line, ...patch } : line)));
  };

  const removeLine = (uid) => setLines((prev) => prev.filter((line) => line.uid !== uid));

  const total = lines.reduce(
    (sum, line) => sum + Number(line.quantity || 0) * Number(line.unitCost || 0),
    0
  );

  const submit = async () => {
    if (!selectedWarehouse) return;
    if (isTransfer && (!toWarehouseId || Number(toWarehouseId) === Number(selectedWarehouse))) {
      toast.error(t('stock.to'));
      return;
    }
    const clean = lines
      .filter((line) => Number(line.quantity) > 0)
      .map((line) => ({
        productId: line.product.id,
        quantity: Number(line.quantity),
        ...(mode === 'receive' ? { unitCost: Number(line.unitCost) || 0 } : {}),
      }));
    if (!clean.length) {
      toast.error(t('stock.emptyLines'));
      return;
    }
    setBusy(true);
    try {
      if (isTransfer) {
        await api.post(
          '/stock/transfers',
          { fromWarehouseId: Number(selectedWarehouse), toWarehouseId: Number(toWarehouseId), note: note || null, lines: clean },
          { idempotencyKey: key }
        );
        toast.success(t('stock.transferred'));
      } else {
        await api.post(
          '/stock/movements',
          {
            type: mode === 'receive' ? 'in' : 'out',
            warehouseId: Number(selectedWarehouse),
            reference: reference || null,
            note: note || null,
            lines: clean,
          },
          { idempotencyKey: key }
        );
        toast.success(mode === 'receive' ? t('stock.received') : t('stock.issued'));
      }
      setLines([]);
      setReference('');
      setNote('');
      setKey(newKey());
      onDone?.();
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitLabel =
    mode === 'receive' ? t('stock.submitReceive') : mode === 'issue' ? t('stock.submitIssue') : t('stock.submitTransfer');

  return (
    <Card>
      <div className="form-grid">
        <div className="form-row">
          <Field label={isTransfer ? t('stock.from') : t('label.warehouse')} required>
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
          {isTransfer ? (
            <Field label={t('stock.to')} required>
              <Select value={toWarehouseId} onChange={(event) => setToWarehouseId(event.target.value)}>
                <option value="">—</option>
                {warehouses
                  .filter((warehouse) => String(warehouse.id) !== String(selectedWarehouse))
                  .map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
              </Select>
            </Field>
          ) : (
            <Field label={t('stock.reference')} hint={t('label.optional')}>
              <Input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="INV-2026-001"
              />
            </Field>
          )}
        </div>

        <Field label={t('label.product')}>
          <ProductPicker onPick={addProduct} />
        </Field>

        {lines.length ? (
          <div className="lines-list">
            {lines.map((line) => (
              <div className="line-row" key={line.uid}>
                <div className="field">
                  <span className="field-label">{line.product.name}</span>
                  <span className="cell-muted">
                    {line.product.sku} · {t('stock.balance')}: {fmt.number(line.product.total_quantity)}{' '}
                    {fmt.unit(line.product.unit)}
                  </span>
                </div>
                <Field label={t('stock.qty')}>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={line.quantity}
                    onChange={(event) => updateLine(line.uid, { quantity: event.target.value })}
                    aria-label={`${t('stock.qty')} ${line.product.name}`}
                  />
                </Field>
                {mode === 'receive' ? (
                  <Field label={t('stock.cost')}>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitCost}
                      onChange={(event) => updateLine(line.uid, { unitCost: event.target.value })}
                    />
                  </Field>
                ) : (
                  <div className="field">
                    <span className="field-label">{t('stock.lineTotal')}</span>
                    <span className="cell-num">
                      {fmt.number(Number(line.quantity || 0))} {fmt.unit(line.product.unit)}
                    </span>
                  </div>
                )}
                <IconButton
                  icon="trash"
                  label={t('action.delete')}
                  variant="danger-ghost"
                  onClick={() => removeLine(line.uid)}
                />
              </div>
            ))}
          </div>
        ) : null}

        <Field label={t('label.note')} hint={t('label.optional')}>
          <Input value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>

        <div className="summary-strip">
          <span>
            {t('po.items')}: {lines.length}
          </span>
          {mode === 'receive' ? (
            <span>
              {t('po.total')}: {fmt.money(total)}
            </span>
          ) : null}
          <Button variant="primary" onClick={submit} loading={busy} icon="check">
            {submitLabel}
          </Button>
        </div>
      </div>
    </Card>
  );
}
