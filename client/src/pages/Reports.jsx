import React, { useState } from 'react';
import { download, qs } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useApi } from '../hooks.js';
import { useToast } from '../ui/Toast.jsx';
import { Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';

const REPORTS = [
  { kind: 'stock', title: 'rep.stock', desc: 'rep.stockDesc', icon: 'layers' },
  { kind: 'low-stock', title: 'rep.lowStock', desc: 'rep.lowStockDesc', icon: 'alert' },
  { kind: 'movements', title: 'rep.movements', desc: 'rep.movementsDesc', icon: 'history' },
  { kind: 'purchases', title: 'rep.purchases', desc: 'rep.purchasesDesc', icon: 'cart' },
];

export default function Reports() {
  const { t, fmt, lang } = useI18n();
  const toast = useToast();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [preview, setPreview] = useState('stock');
  const [busy, setBusy] = useState('');

  const warehouses = useApi('/warehouses');
  const params = {
    from: from ? `${from}T00:00:00.000Z` : '',
    to: to ? `${to}T23:59:59.999Z` : '',
    warehouseId,
    lang,
  };
  const data = useApi(`/reports/${preview}${qs(params)}`);

  const exportFile = async (kind, format) => {
    setBusy(`${kind}-${format}`);
    try {
      await download(`/reports/${kind}${qs({ ...params, format })}`, `${kind}-report.${format}`);
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="page">
      <PageHeader title={t('rep.title')} subtitle={t('rep.subtitle')} />

      <Card>
        <div className="toolbar">
          <label className="field" style={{ minWidth: 150 }}>
            <span className="field-label">{t('label.from')}</span>
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="field" style={{ minWidth: 150 }}>
            <span className="field-label">{t('label.to')}</span>
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
          <label className="field" style={{ minWidth: 190 }}>
            <span className="field-label">{t('label.warehouse')}</span>
            <Select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
              <option value="">{t('label.all')}</option>
              {(warehouses.data?.items || []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
      </Card>

      <div className="grid-3">
        {REPORTS.map((report) => (
          <Card key={report.kind} className="report-card">
            <div className="stat-icon">
              <Icon name={report.icon} size={17} />
            </div>
            <h3>{t(report.title)}</h3>
            <p>{t(report.desc)}</p>
            <div className="report-actions">
              <Button
                size="sm"
                icon="download"
                loading={busy === `${report.kind}-xlsx`}
                onClick={() => exportFile(report.kind, 'xlsx')}
              >
                {t('rep.exportExcel')}
              </Button>
              <Button
                size="sm"
                icon="download"
                loading={busy === `${report.kind}-pdf`}
                onClick={() => exportFile(report.kind, 'pdf')}
              >
                {t('rep.exportPdf')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPreview(report.kind)}>
                {t('rep.preview')}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Card
        title={t(REPORTS.find((report) => report.kind === preview)?.title || 'rep.stock')}
        actions={
          <span className="cell-muted">
            {fmt.number(data.data?.rows?.length || 0)} {t('rep.rows')}
          </span>
        }
      >
        {data.loading ? (
          <div className="table-skeleton">
            <Skeleton height={16} />
            <Skeleton height={16} />
            <Skeleton height={16} />
            <Skeleton height={16} />
          </div>
        ) : data.data?.rows?.length ? (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  {data.data.columns.map((column) => (
                    <th key={column.key} style={{ textAlign: column.align || 'left' }}>
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.data.rows.slice(0, 100).map((row, index) => (
                  <tr key={index}>
                    {data.data.columns.map((column) => (
                      <td
                        key={column.key}
                        data-label={column.label}
                        style={{ textAlign: column.align || 'left' }}
                        className={column.align === 'right' ? 'cell-num' : ''}
                      >
                        {typeof row[column.key] === 'number' ? fmt.number(row[column.key]) : row[column.key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="chart" title={t('rep.empty')} />
        )}
      </Card>
    </div>
  );
}
