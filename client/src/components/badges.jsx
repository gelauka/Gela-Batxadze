import React from 'react';
import { useI18n } from '../i18n.jsx';

const MOVEMENT_LABEL = {
  in: 'stock.typeIn',
  out: 'stock.typeOut',
  adjust: 'stock.typeAdjust',
  transfer_in: 'stock.typeTransferIn',
  transfer_out: 'stock.typeTransferOut',
};

const MOVEMENT_TONE = {
  in: 'success',
  transfer_in: 'brand',
  out: 'warning',
  transfer_out: 'neutral',
  adjust: 'danger',
};

export function MovementBadge({ type }) {
  const { t } = useI18n();
  return (
    <span className={`badge badge-${MOVEMENT_TONE[type] || 'neutral'}`}>
      {t(MOVEMENT_LABEL[type] || 'stock.type')}
    </span>
  );
}

const STATUS_TONE = {
  draft: 'neutral',
  ordered: 'brand',
  received: 'success',
  cancelled: 'danger',
};

export function StatusBadge({ status }) {
  const { t } = useI18n();
  return <span className={`badge badge-${STATUS_TONE[status] || 'neutral'}`}>{t(`po.status.${status}`)}</span>;
}
