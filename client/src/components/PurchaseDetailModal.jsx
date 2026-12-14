import React, { useState } from 'react';
import { api, newKey } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useApi } from '../hooks.js';
import { useToast } from '../ui/Toast.jsx';
import { Button, ConfirmDialog, EmptyState, Modal, Skeleton } from '../ui/index.jsx';
import { StatusBadge } from './badges.jsx';

export default function PurchaseDetailModal({ open, onClose, orderId, canWrite, canReceive, onChanged }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const { data, loading, reload } = useApi(open && orderId ? `/purchases/${orderId}` : '', [orderId, open]);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const order = data?.order;

  const run = async (action) => {
    setBusy(true);
    try {
      if (action === 'receive') {
        await api.post(`/purchases/${order.id}/receive`, {}, { idempotencyKey: newKey() });
        toast.success(t('po.received'));
      } else if (action === 'cancel') {
        await api.patch(`/purchases/${order.id}`, { status: 'cancelled' }, { idempotencyKey: newKey() });
        toast.success(t('po.cancelled'));
      } else if (action === 'ordered') {
        await api.patch(`/purchases/${order.id}`, { status: 'ordered' }, { idempotencyKey: newKey() });
        toast.success(t('po.saved'));
      } else if (action === 'delete') {
        await api.del(`/purchases/${order.id}`);
        toast.success(t('products.deleted'));
        onChanged?.();
        onClose?.();
        return;
      }
      setConfirm(null);
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy(false);
    }
  };

  const total = order?.items?.reduce((sum, item) => sum + item.quantity * item.unit_cost, 0) || 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={order ? `${t('po.detail')} · ${order.number}` : t('po.detail')}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('action.close')}
          </Button>
          {order && canWrite && order.status === 'draft' ? (
            <Button icon="check" onClick={() => run('ordered')} loading={busy}>
              {t('po.markOrdered')}
            </Button>
          ) : null}
          {order && canReceive && ['draft', 'ordered'].includes(order.status) ? (
            <Button variant="primary" icon="arrowDown" onClick={() => setConfirm('receive')}>
              {t('po.receive')}
            </Button>
          ) : null}
          {order && canWrite && ['draft', 'ordered'].includes(order.status) ? (
            <Button variant="danger-ghost" onClick={() => setConfirm('cancel')}>
              {t('po.cancel')}
            </Button>
          ) : null}
          {order && canWrite && order.status === 'draft' ? (
            <Button variant="danger-ghost" icon="trash" onClick={() => setConfirm('delete')}>
              {t('action.delete')}
            </Button>
          ) : null}
        </>
      }
    >
      {loading || !order ? (
        <div className="form-grid">
          <Skeleton height={22} width="50%" />
          <Skeleton height={14} width="30%" />
          <Skeleton height={120} radius={10} />
        </div>
      ) : (
        <div className="form-grid" style={{ gap: 18 }}>
          <div className="detail-head">
            <div>
              <h3 className="detail-title">{order.supplier_name}</h3>
              <p className="detail-sub">
                {order.number} · {order.warehouse_name} · {fmt.date(order.created_at)}
              </p>
            </div>
            <StatusBadge status={order.status} />
          </div>

          <div className="kv">
            <div className="kv-item">
              <small>{t('po.expected')}</small>
              <strong>{order.expected_at ? fmt.date(order.expected_at) : '—'}</strong>
            </div>
            <div className="kv-item">
              <small>{t('po.receivedAt')}</small>
              <strong>{order.received_at ? fmt.dateTime(order.received_at) : '—'}</strong>
            </div>
            <div className="kv-item">
              <small>{t('label.user')}</small>
              <strong>{order.user_name || '—'}</strong>
            </div>
            <div className="kv-item">
              <small>{t('po.total')}</small>
              <strong>{fmt.money(total)}</strong>
            </div>
          </div>

          {order.note ? <p className="cell-muted">{order.note}</p> : null}

          {order.items.length ? (
            <div className="table-wrap" style={{ margin: 0, padding: 0 }}>
              <table className="table" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>{t('label.product')}</th>
                    <th style={{ textAlign: 'right' }}>{t('stock.qty')}</th>
                    <th style={{ textAlign: 'right' }}>{t('po.unitCost')}</th>
                    <th style={{ textAlign: 'right' }}>{t('stock.lineTotal')}</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="cell-stack">
                          <strong>{item.product_name}</strong>
                          <small>{item.sku}</small>
                        </div>
                      </td>
                      <td className="cell-num" style={{ textAlign: 'right' }}>
                        {fmt.number(item.quantity)} {fmt.unit(item.unit)}
                      </td>
                      <td className="cell-num" style={{ textAlign: 'right' }}>
                        {fmt.money(item.unit_cost)}
                      </td>
                      <td className="cell-num" style={{ textAlign: 'right' }}>
                        {fmt.money(item.quantity * item.unit_cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={t('po.noItems')} icon="cart" />
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirm === 'receive'}
        title={t('po.receive')}
        message={t('po.receiveConfirm')}
        confirmLabel={t('po.receive')}
        danger={false}
        busy={busy}
        onConfirm={() => run('receive')}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'cancel'}
        title={t('po.cancel')}
        message={t('po.cancelConfirm')}
        busy={busy}
        onConfirm={() => run('cancel')}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title={t('action.delete')}
        message={t('po.deleteConfirm')}
        busy={busy}
        onConfirm={() => run('delete')}
        onClose={() => setConfirm(null)}
      />
    </Modal>
  );
}
