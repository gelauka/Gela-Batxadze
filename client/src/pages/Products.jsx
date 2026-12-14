import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { useApi, useDebounced } from '../hooks.js';
import { useToast } from '../ui/Toast.jsx';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  IconButton,
  Input,
  PageHeader,
  Pagination,
  Select,
} from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';
import ProductFormModal from '../components/ProductFormModal.jsx';
import ProductDetailModal from '../components/ProductDetailModal.jsx';

export default function Products() {
  const { t, fmt } = useI18n();
  const { can } = useSession();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 320);
  const [category, setCategory] = useState('');
  const [low, setLow] = useState(searchParams.get('low') === '1');
  const [sort, setSort] = useState('name');
  const [dir, setDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState('');

  const list = useApi(
    `/products${qs({ search: debounced, category, low: low ? '1' : '', sort, dir, page, limit: 20 })}`
  );
  const meta = useApi('/products/meta');

  useEffect(() => {
    setPage(1);
  }, [debounced, category, low, sort, dir]);

  // Keep the "low stock only" filter in sync with the dashboard link.
  useEffect(() => {
    setLow(searchParams.get('low') === '1');
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get('new') === '1' && can('products.write')) {
      setEditing({ fresh: true });
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lookup = async (event) => {
    event.preventDefault();
    const code = scan.trim();
    if (!code) return;
    try {
      const result = await api.get(`/products/lookup${qs({ code })}`);
      setDetailId(result.product.id);
      setScan('');
    } catch (err) {
      toast.error(err.status === 404 ? t('products.notFound') : err.message);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.del(`/products/${deleting.id}`);
      toast.success(t('products.deleted'));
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
      label: t('label.product'),
      render: (row) => (
        <div className="cell-stack">
          <strong>{row.name}</strong>
          <small>{row.sku}</small>
        </div>
      ),
    },
    { key: 'category', label: t('label.category'), render: (row) => row.category || <span className="cell-muted">—</span> },
    {
      key: 'total_quantity',
      label: t('products.totalQty'),
      align: 'right',
      render: (row) => {
        const isLow = row.min_stock > 0 && row.total_quantity <= row.min_stock;
        return (
          <span className={`badge ${isLow ? 'badge-warning' : 'badge-neutral'}`}>
            {fmt.number(row.total_quantity)} {fmt.unit(row.unit)}
          </span>
        );
      },
    },
    {
      key: 'min_stock',
      label: t('label.minimum'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.number(row.min_stock)}</span>,
    },
    {
      key: 'cost_price',
      label: t('products.costPrice'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.money(row.cost_price)}</span>,
    },
    {
      key: 'sale_price',
      label: t('products.salePrice'),
      align: 'right',
      render: (row) => <span className="cell-num">{fmt.money(row.sale_price)}</span>,
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      width: 96,
      render: (row) => (
        <div className="chip-row" style={{ justifyContent: 'flex-end' }} onClick={(event) => event.stopPropagation()}>
          {can('products.write') ? (
            <>
              <IconButton icon="edit" label={t('action.edit')} size="sm" onClick={() => setEditing(row)} />
              <IconButton
                icon="trash"
                label={t('action.delete')}
                size="sm"
                variant="danger-ghost"
                onClick={() => setDeleting(row)}
              />
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title={t('products.title')}
        subtitle={t('products.subtitle')}
        actions={
          can('products.write') ? (
            <Button variant="primary" icon="plus" onClick={() => setEditing({ fresh: true })}>
              {t('products.add')}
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
              placeholder={t('products.searchPlaceholder')}
              aria-label={t('action.search')}
            />
          </div>
          <Select value={category} onChange={(event) => setCategory(event.target.value)} style={{ width: 170 }} aria-label={t('label.category')}>
            <option value="">{t('label.category')}: {t('label.all')}</option>
            {(meta.data?.categories || []).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          <Select value={sort} onChange={(event) => setSort(event.target.value)} style={{ width: 150 }} aria-label={t('label.total')}>
            <option value="name">{t('label.name')}</option>
            <option value="quantity">{t('products.totalQty')}</option>
            <option value="sku">{t('products.sku')}</option>
            <option value="updated_at">{t('label.date')}</option>
          </Select>
          <IconButton
            icon={dir === 'asc' ? 'arrowUp' : 'arrowDown'}
            label="sort direction"
            variant="secondary"
            onClick={() => setDir(dir === 'asc' ? 'desc' : 'asc')}
          />
          <label className="checkbox">
            <input type="checkbox" checked={low} onChange={(event) => setLow(event.target.checked)} />
            {t('products.lowOnly')}
          </label>
        </div>

        <form className="toolbar" onSubmit={lookup} style={{ marginBottom: 14 }}>
          <div className="search-field" style={{ maxWidth: 340 }}>
            <Icon name="scan" size={16} />
            <Input
              value={scan}
              onChange={(event) => setScan(event.target.value)}
              placeholder={t('products.scanHint')}
              aria-label={t('products.scan')}
              inputMode="numeric"
            />
          </div>
          <Button type="submit" icon="scan">
            {t('products.scan')}
          </Button>
        </form>

        <DataTable
          columns={columns}
          rows={list.data?.items}
          loading={list.loading}
          empty={t('products.empty')}
          onRowClick={(row) => setDetailId(row.id)}
          minWidth={860}
        />
        <Pagination page={page} total={list.data?.total || 0} limit={20} onChange={setPage} />
      </Card>

      <ProductFormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        product={editing?.fresh ? null : editing}
        categories={meta.data?.categories || []}
        units={meta.data?.units || []}
        onSaved={() => list.reload()}
      />

      <ProductDetailModal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        productId={detailId}
        canEdit={can('products.write')}
        onEdit={(product) => {
          setDetailId(null);
          setEditing(product);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('action.delete')}
        message={t('products.deleteConfirm', { name: deleting?.name || '' })}
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
