import React from 'react';
import { useI18n } from '../i18n.jsx';
import { useApi } from '../hooks.js';
import { Button, EmptyState, Modal, Skeleton } from '../ui/index.jsx';
import { MovementBadge } from './badges.jsx';

export default function ProductDetailModal({ open, onClose, productId, canEdit, onEdit }) {
  const { t, fmt } = useI18n();
  const { data, loading } = useApi(open && productId ? `/products/${productId}` : '', [productId, open]);

  const product = data?.product;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('products.detail')}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('action.close')}
          </Button>
          {canEdit && product ? (
            <Button variant="primary" icon="edit" onClick={() => onEdit?.(product)}>
              {t('action.edit')}
            </Button>
          ) : null}
        </>
      }
    >
      {loading || !product ? (
        <div className="form-grid">
          <Skeleton height={22} width="55%" />
          <Skeleton height={14} width="35%" />
          <Skeleton height={80} radius={10} />
          <Skeleton height={120} radius={10} />
        </div>
      ) : (
        <div className="form-grid" style={{ gap: 18 }}>
          <div className="detail-head">
            <div>
              <h3 className="detail-title">{product.name}</h3>
              <p className="detail-sub">
                {product.sku}
                {product.barcode ? ` · ${product.barcode}` : ''}
              </p>
            </div>
            <span className={`badge ${product.min_stock > 0 && product.total_quantity <= product.min_stock ? 'badge-warning' : 'badge-success'}`}>
              {fmt.number(product.total_quantity)} {fmt.unit(product.unit)}
            </span>
          </div>

          <div className="kv">
            <div className="kv-item">
              <small>{t('label.category')}</small>
              <strong>{product.category || '—'}</strong>
            </div>
            <div className="kv-item">
              <small>{t('products.minStock')}</small>
              <strong>{fmt.number(product.min_stock)}</strong>
            </div>
            <div className="kv-item">
              <small>{t('products.costPrice')}</small>
              <strong>{fmt.money(product.cost_price)}</strong>
            </div>
            <div className="kv-item">
              <small>{t('products.salePrice')}</small>
              <strong>{fmt.money(product.sale_price)}</strong>
            </div>
          </div>

          <div>
            <p className="card-title" style={{ marginBottom: 8 }}>
              {t('products.stockByWarehouse')}
            </p>
            {data.stock.length ? (
              <div className="table-wrap" style={{ margin: 0, padding: 0 }}>
                <table className="table" style={{ minWidth: 320 }}>
                  <thead>
                    <tr>
                      <th>{t('label.warehouse')}</th>
                      <th style={{ textAlign: 'right' }}>{t('label.quantity')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stock.map((row) => (
                      <tr key={row.warehouse_id}>
                        <td>
                          {row.warehouse_name} <span className="cell-muted">({row.code})</span>
                        </td>
                        <td className="cell-num" style={{ textAlign: 'right' }}>
                          {fmt.number(row.quantity)} {fmt.unit(product.unit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title={t('stock.levelsEmpty')} icon="layers" />
            )}
          </div>

          <div>
            <p className="card-title" style={{ marginBottom: 8 }}>
              {t('products.history')}
            </p>
            {data.movements.length ? (
              <div className="list">
                {data.movements.slice(0, 8).map((row) => (
                  <div className="list-row" key={row.id}>
                    <MovementBadge type={row.type} />
                    <div className="list-main">
                      <strong>{row.warehouse_name}</strong>
                      <small>
                        {fmt.dateTime(row.created_at)}
                        {row.user_name ? ` · ${row.user_name}` : ''}
                        {row.reference ? ` · ${row.reference}` : ''}
                      </small>
                    </div>
                    <div className="list-side">
                      {row.quantity > 0 ? '+' : ''}
                      {fmt.number(row.quantity)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t('stock.movementsEmpty')} icon="history" />
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
