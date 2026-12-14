import React, { useEffect, useMemo, useState } from 'react';
import { api, newKey } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useToast } from '../ui/Toast.jsx';
import { Button, Field, IconButton, Input, Modal, Select, Textarea } from '../ui/index.jsx';
import ProductPicker from './ProductPicker.jsx';

export default function PurchaseFormModal({ open, onClose, suppliers = [], warehouses = [], onSaved }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [expectedAt, setExpectedAt] = useState('');
  const [note, setNote] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const defaultWarehouse = useMemo(
    () => warehouses.find((warehouse) => warehouse.is_default)?.id || warehouses[0]?.id || '',
    [warehouses]
  );

  useEffect(() => {
    if (!open) return;
    setSupplierId(suppliers[0]?.id || '');
    setWarehouseId(defaultWarehouse);
    setExpectedAt('');
    setNote('');
    setItems([]);
    setError('');
  }, [open, suppliers, defaultWarehouse]);

  const addProduct = (product) => {
    setItems((prev) => {
      if (prev.some((item) => item.product.id === product.id)) return prev;
      return [
        ...prev,
        {
          uid: `${product.id}-${Date.now()}`,
          product,
          quantity: 1,
          unitCost: product.cost_price || 0,
        },
      ];
    });
  };

  const updateItem = (uid, patch) =>
    setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item)));

  const total = items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unitCost || 0), 0);

  const submit = async (status) => {
    setError('');
    if (!supplierId || !warehouseId) {
      setError(t('po.createHint'));
      return;
    }
    const clean = items
      .filter((item) => Number(item.quantity) > 0)
      .map((item) => ({
        productId: item.product.id,
        quantity: Number(item.quantity),
        unitCost: Number(item.unitCost) || 0,
      }));
    if (!clean.length) {
      setError(t('stock.emptyLines'));
      return;
    }
    setBusy(true);
    try {
      await api.post(
        '/purchases',
        {
          supplierId: Number(supplierId),
          warehouseId: Number(warehouseId),
          expectedAt: expectedAt || null,
          note: note || null,
          status,
          items: clean,
        },
        { idempotencyKey: newKey() }
      );
      toast.success(t('po.saved'));
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('po.add')}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('action.cancel')}
          </Button>
          <Button onClick={() => submit('draft')} loading={busy}>
            {t('po.status.draft')}
          </Button>
          <Button variant="primary" icon="check" onClick={() => submit('ordered')} loading={busy}>
            {t('po.markOrdered')}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <div className="form-row">
          <Field label={t('po.supplier')} required>
            <Select value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
              <option value="">—</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('label.warehouse')} required>
            <Select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
              <option value="">—</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t('po.expected')} hint={t('label.optional')}>
          <Input type="date" value={expectedAt} onChange={(event) => setExpectedAt(event.target.value)} />
        </Field>

        <Field label={t('label.product')}>
          <ProductPicker onPick={addProduct} />
        </Field>

        {items.length ? (
          <div className="lines-list">
            {items.map((item) => (
              <div className="line-row" key={item.uid}>
                <div className="field">
                  <span className="field-label">{item.product.name}</span>
                  <span className="cell-muted">{item.product.sku}</span>
                </div>
                <Field label={t('stock.qty')}>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={item.quantity}
                    onChange={(event) => updateItem(item.uid, { quantity: event.target.value })}
                  />
                </Field>
                <Field label={t('po.unitCost')}>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitCost}
                    onChange={(event) => updateItem(item.uid, { unitCost: event.target.value })}
                  />
                </Field>
                <IconButton
                  icon="trash"
                  label={t('action.delete')}
                  variant="danger-ghost"
                  onClick={() => setItems((prev) => prev.filter((row) => row.uid !== item.uid))}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="cell-muted">{t('po.createHint')}</p>
        )}

        <Field label={t('label.note')} hint={t('label.optional')}>
          <Textarea value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>

        <div className="summary-strip">
          <span>
            {t('po.items')}: {items.length}
          </span>
          <span>
            {t('po.total')}: {fmt.money(total)}
          </span>
        </div>
        {error ? <p className="form-error">{error}</p> : null}
      </div>
    </Modal>
  );
}
