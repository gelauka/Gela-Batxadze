import React, { useState } from 'react';
import { api, download, newKey } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useApi } from '../hooks.js';
import { useToast } from '../ui/Toast.jsx';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  IconButton,
  PageHeader,
  Skeleton,
} from '../ui/index.jsx';

export default function Settings() {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const { data, loading, reload } = useApi('/settings/overview');
  const [busy, setBusy] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);

  const run = async (key, fn, success) => {
    setBusy(key);
    try {
      await fn();
      if (success) toast.success(success);
      reload();
    } catch (err) {
      toast.error(err.message === 'err.network' ? t('err.network') : err.message);
    } finally {
      setBusy('');
    }
  };

  const counts = data?.counts;

  return (
    <div className="page">
      <PageHeader title={t('set.title')} subtitle={t('set.subtitle')} />

      <Card title={t('set.system')}>
          {loading ? (
            <div className="table-skeleton">
              <Skeleton height={16} />
              <Skeleton height={16} />
              <Skeleton height={16} />
            </div>
          ) : (
            <div className="form-grid">
              <div className="kv">
                <div className="kv-item">
                  <small>{t('set.version')}</small>
                  <strong>{data?.version}</strong>
                </div>
                <div className="kv-item">
                  <small>{t('set.database')}</small>
                  <strong>{fmt.bytes(data?.database?.size)}</strong>
                </div>
              </div>
              <div className="kv">
                <div className="kv-item">
                  <small>{t('set.products')}</small>
                  <strong>{fmt.number(counts?.products)}</strong>
                </div>
                <div className="kv-item">
                  <small>{t('set.warehouses')}</small>
                  <strong>{fmt.number(counts?.warehouses)}</strong>
                </div>
                <div className="kv-item">
                  <small>{t('set.suppliers')}</small>
                  <strong>{fmt.number(counts?.suppliers)}</strong>
                </div>
                <div className="kv-item">
                  <small>{t('set.orders')}</small>
                  <strong>{fmt.number(counts?.orders)}</strong>
                </div>
                <div className="kv-item">
                  <small>{t('set.movements')}</small>
                  <strong>{fmt.number(counts?.movements)}</strong>
                </div>
                <div className="kv-item">
                  <small>{t('set.users')}</small>
                  <strong>{fmt.number(counts?.users)}</strong>
                </div>
                <div className="kv-item">
                  <small>{t('set.auditEntries')}</small>
                  <strong>{fmt.number(counts?.audit)}</strong>
                </div>
              </div>
              <p className="cell-muted">{t('set.backupHint')}</p>
            </div>
          )}
      </Card>

      <Card
        title={t('set.backups')}
        actions={
          <Button
            icon="download"
            onClick={() => run('backup', () => api.post('/settings/backups', {}, { idempotencyKey: newKey() }), t('set.backupCreated'))}
            loading={busy === 'backup'}
          >
            {t('set.backupCreate')}
          </Button>
        }
      >
        {loading ? (
          <div className="table-skeleton">
            <Skeleton height={16} />
            <Skeleton height={16} />
          </div>
        ) : data?.backups?.length ? (
          <div className="table-wrap" style={{ margin: 0, padding: 0 }}>
            <table className="table" style={{ minWidth: 480 }}>
              <thead>
                <tr>
                  <th>{t('label.name')}</th>
                  <th>{t('set.createdAt')}</th>
                  <th style={{ textAlign: 'right' }}>{t('set.size')}</th>
                  <th style={{ width: 100 }} />
                </tr>
              </thead>
              <tbody>
                {data.backups.map((backup) => (
                  <tr key={backup.name}>
                    <td data-label={t('label.name')}>
                      <span className="cell-strong">{backup.name}</span>
                    </td>
                    <td className="cell-muted" data-label={t('set.createdAt')}>
                      {fmt.dateTime(backup.createdAt)}
                    </td>
                    <td className="cell-num" data-label={t('set.size')} style={{ textAlign: 'right' }}>
                      {fmt.bytes(backup.size)}
                    </td>
                    <td>
                      <div className="chip-row" style={{ justifyContent: 'flex-end' }}>
                        <IconButton
                          icon="download"
                          label={t('action.download')}
                          size="sm"
                          onClick={() =>
                            download(`/settings/backups/${encodeURIComponent(backup.name)}`, backup.name).catch((err) =>
                              toast.error(err.message)
                            )
                          }
                        />
                        <IconButton
                          icon="trash"
                          label={t('action.delete')}
                          size="sm"
                          variant="danger-ghost"
                          onClick={() => setConfirmDelete(backup)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="database" title={t('set.backupEmpty')} />
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={t('action.delete')}
        message={confirmDelete?.name}
        busy={busy === 'backup-delete'}
        onConfirm={async () => {
          await run(
            'backup-delete',
            () => api.del(`/settings/backups/${encodeURIComponent(confirmDelete.name)}`),
            t('set.backupDeleted')
          );
          setConfirmDelete(null);
        }}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  );
}
