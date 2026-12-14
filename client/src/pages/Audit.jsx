import React, { useState } from 'react';
import { qs } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useApi, useDebounced } from '../hooks.js';
import { Badge, Button, Card, DataTable, IconButton, Input, Modal, PageHeader, Pagination, Select } from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';

export default function Audit() {
  const { t, fmt } = useI18n();
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 320);
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);

  const meta = useApi('/audit/meta');
  const list = useApi(
    `/audit${qs({
      search: debounced,
      entity,
      from: from ? `${from}T00:00:00.000Z` : '',
      to: to ? `${to}T23:59:59.999Z` : '',
      page,
      limit: 30,
    })}`
  );

  const columns = [
    {
      key: 'created_at',
      label: t('aud.when'),
      render: (row) => <span className="cell-muted">{fmt.dateTime(row.created_at)}</span>,
    },
    {
      key: 'user_name',
      label: t('label.user'),
      render: (row) => row.user_name || <span className="cell-muted">—</span>,
    },
    {
      key: 'action',
      label: t('aud.action'),
      render: (row) => <Badge tone={row.action.includes('delete') ? 'danger' : row.action.includes('create') ? 'success' : 'neutral'}>{row.action}</Badge>,
    },
    {
      key: 'entity',
      label: t('aud.entity'),
      render: (row) => (
        <span>
          {row.entity}
          {row.entity_id ? <span className="cell-muted"> #{row.entity_id}</span> : null}
        </span>
      ),
    },
    {
      key: 'details',
      label: '',
      align: 'right',
      width: 60,
      render: (row) =>
        row.details ? (
          <IconButton icon="eye" label={t('action.details')} size="sm" onClick={() => setDetail(row)} />
        ) : null,
    },
  ];

  return (
    <div className="page">
      <PageHeader title={t('aud.title')} subtitle={t('aud.subtitle')} />

      <Card>
        <div className="toolbar" style={{ marginBottom: 16 }}>
          <div className="search-field">
            <Icon name="search" size={16} />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={t('action.search')}
              aria-label={t('action.search')}
            />
          </div>
          <Select
            value={entity}
            onChange={(event) => {
              setEntity(event.target.value);
              setPage(1);
            }}
            style={{ width: 170 }}
            aria-label={t('aud.entity')}
          >
            <option value="">{t('aud.entity')}: {t('label.all')}</option>
            {(meta.data?.entities || []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
          <Input
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
            }}
            style={{ width: 150 }}
            aria-label={t('label.from')}
          />
          <Input
            type="date"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
            }}
            style={{ width: 150 }}
            aria-label={t('label.to')}
          />
        </div>

        <DataTable
          columns={columns}
          rows={list.data?.items}
          loading={list.loading}
          empty={t('aud.empty')}
          minWidth={760}
        />
        <Pagination page={page} total={list.data?.total || 0} limit={30} onChange={setPage} />
      </Card>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={t('aud.changes')}
        subtitle={detail ? `${detail.action} · ${detail.entity} #${detail.entity_id || '—'}` : ''}
        footer={
          <Button variant="ghost" onClick={() => setDetail(null)}>
            {t('action.close')}
          </Button>
        }
      >
        <pre className="json-view">{JSON.stringify(detail?.details, null, 2)}</pre>
      </Modal>
    </div>
  );
}
