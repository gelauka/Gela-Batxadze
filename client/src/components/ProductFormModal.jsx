import React, { useEffect, useState } from 'react';
import { api, newKey } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useToast } from '../ui/Toast.jsx';
import { Button, Field, Input, Modal, Select } from '../ui/index.jsx';

const EMPTY = {
  sku: '',
  barcode: '',
  name: '',
  category: '',
  unit: 'pcs',
  minStock: 0,
  costPrice: 0,
  salePrice: 0,
};

export default function ProductFormModal({ open, onClose, product, categories = [], units = [], onSaved }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    setForm(
      product
        ? {
            sku: product.sku || '',
            barcode: product.barcode || '',
            name: product.name || '',
            category: product.category || '',
            unit: product.unit || 'pcs',
            minStock: product.min_stock ?? 0,
            costPrice: product.cost_price ?? 0,
            salePrice: product.sale_price ?? 0,
          }
        : EMPTY
    );
  }, [open, product]);

  const set = (key) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async (event) => {
    event?.preventDefault?.();
    setBusy(true);
    setErrors({});
    setFormError('');
    const payload = {
      sku: form.sku.trim(),
      barcode: form.barcode.trim() || null,
      name: form.name.trim(),
      category: form.category.trim() || null,
      unit: form.unit,
      minStock: Number(form.minStock) || 0,
      costPrice: Number(form.costPrice) || 0,
      salePrice: Number(form.salePrice) || 0,
    };
    try {
      const result = product
        ? await api.patch(`/products/${product.id}`, payload, { idempotencyKey: newKey() })
        : await api.post('/products', payload, { idempotencyKey: newKey() });
      toast.success(t('products.saved'));
      onSaved?.(result.product);
      onClose?.();
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      setFormError(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? t('products.edit') : t('products.add')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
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
          <Field label={t('products.sku')} required error={errors.sku}>
            <Input value={form.sku} onChange={set('sku')} placeholder="SKU-001" required autoFocus />
          </Field>
          <Field label={t('label.barcode')} error={errors.barcode} hint={t('label.optional')}>
            <Input value={form.barcode} onChange={set('barcode')} placeholder="4600000000000" inputMode="numeric" />
          </Field>
        </div>
        <Field label={t('label.name')} required error={errors.name}>
          <Input value={form.name} onChange={set('name')} required />
        </Field>
        <div className="form-row">
          <Field label={t('label.category')} error={errors.category}>
            <Input value={form.category} onChange={set('category')} list="product-categories" />
            <datalist id="product-categories">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </Field>
          <Field label={t('label.unit')}>
            <Select value={form.unit} onChange={set('unit')}>
              {(units.length ? units : ['pcs', 'kg', 'g', 'l', 'box', 'pack']).map((unit) => (
                <option key={unit} value={unit}>
                  {fmt.unit(unit)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="form-row">
          <Field label={t('products.minStock')} error={errors.minStock} hint={t('dash.lowStock')}>
            <Input type="number" min="0" step="1" value={form.minStock} onChange={set('minStock')} />
          </Field>
          <Field label={`${t('products.costPrice')} (₾)`} error={errors.costPrice}>
            <Input type="number" min="0" step="0.01" value={form.costPrice} onChange={set('costPrice')} />
          </Field>
        </div>
        <Field label={`${t('products.salePrice')} (₾)`} error={errors.salePrice}>
          <Input type="number" min="0" step="0.01" value={form.salePrice} onChange={set('salePrice')} />
        </Field>
        {formError ? <p className="form-error">{formError}</p> : null}
      </form>
    </Modal>
  );
}
