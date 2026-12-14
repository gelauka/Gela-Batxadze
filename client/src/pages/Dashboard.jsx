import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { qs } from '../api.js';
import { useApi } from '../hooks.js';
import { Button, Card, EmptyState, MovementChart, PageHeader, Select, StatCard } from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';
import { MovementBadge } from '../components/badges.jsx';

export default function Dashboard() {
  const { t, fmt } = useI18n();
  const { can } = useSession();
  const navigate = useNavigate();
  const [warehouseId, setWarehouseId] = useState('');
  const { data, loading } = useApi(`/dashboard${qs({ warehouseId })}`);
  const warehouses = useApi('/warehouses');

  const stats = data?.stats;
  const empty = !loading && stats && stats.productCount === 0;

  return (
    <div className="page">
      <PageHeader
        title={t('dash.title')}
        subtitle={t('dash.subtitle')}
        actions={
          empty ? null : (
            <>
              <Select
                value={warehouseId}
                onChange={(event) => setWarehouseId(event.target.value)}
                style={{ minWidth: 170 }}
                aria-label={t('label.warehouse')}
              >
                <option value="">{t('label.all')}</option>
                {(warehouses.data?.items || []).map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </Select>
              {can('stock.write') ? (
                <>
                  <Button icon="arrowDown" onClick={() => navigate('/stock?tab=receive')}>
                    {t('dash.receive')}
                  </Button>
                  <Button icon="arrowUp" onClick={() => navigate('/stock?tab=issue')}>
                    {t('dash.issue')}
                  </Button>
                </>
              ) : null}
              {can('products.write') ? (
                <Button variant="primary" icon="plus" onClick={() => navigate('/products?new=1')}>
                  {t('dash.addProduct')}
                </Button>
              ) : null}
            </>
          )
        }
      />

      {empty ? (
        <Card>
          <EmptyState
            icon="box"
            title={t('dash.empty')}
            action={
              can('products.write') ? (
                <Button variant="primary" icon="plus" onClick={() => navigate('/products?new=1')}>
                  {t('dash.addProduct')}
                </Button>
              ) : null
            }
          />
        </Card>
      ) : null}

      {!empty ? (
        <>
          <div className="grid-stats">
            <StatCard
              label={t('dash.products')}
              value={loading ? '—' : fmt.number(stats?.productCount)}
              icon="box"
              hint={`${fmt.number(stats?.warehouseCount)} ${t('nav.warehouses').toLowerCase()}`}
            />
            <StatCard
              label={t('dash.stockValue')}
              value={loading ? '—' : fmt.money(stats?.stockValue)}
              icon="database"
              tone="ok"
              hint={`${fmt.number(stats?.stockUnits)} ${t('dash.units')}`}
            />
            <StatCard
              label={t('dash.lowStock')}
              value={loading ? '—' : fmt.number(stats?.lowStockCount)}
              icon="alert"
              tone={stats?.lowStockCount ? 'warn' : 'ok'}
              hint={t('dash.pendingOrders') + `: ${fmt.number(stats?.pendingOrders)}`}
            />
            <StatCard
              label={t('dash.todayMoves')}
              value={loading ? '—' : fmt.number(stats?.todayOperations)}
              icon="layers"
              hint={`+${fmt.number(stats?.todayIn)} / −${fmt.number(stats?.todayOut)}`}
            />
          </div>

          <div className="grid-2">
            <Card title={t('dash.chart')}>
              {loading ? (
                <div className="table-skeleton">
                  <div className="skeleton" style={{ height: 140, borderRadius: 10 }} />
                </div>
              ) : (
                <>
                  <MovementChart data={data?.series || []} />
                  <div className="legend">
                    <span>
                      <i style={{ background: '#4f46e5' }} />
                      {t('dash.inbound')}
                    </span>
                    <span>
                      <i style={{ background: '#f59e0b' }} />
                      {t('dash.outbound')}
                    </span>
                  </div>
                </>
              )}
            </Card>

            <Card
              title={t('dash.lowStockList')}
              actions={
                <Link to="/products?low=1" className="btn btn-ghost btn-sm">
                  {t('dash.viewAll')}
                  <Icon name="arrowRight" size={14} />
                </Link>
              }
            >
              {loading ? (
                <div className="table-skeleton">
                  <div className="skeleton" style={{ height: 14 }} />
                  <div className="skeleton" style={{ height: 14 }} />
                  <div className="skeleton" style={{ height: 14 }} />
                </div>
              ) : data?.lowStock?.length ? (
                <div className="list">
                  {data.lowStock.map((product) => (
                    <div className="list-row" key={product.id}>
                      <div className="list-main">
                        <strong>{product.name}</strong>
                        <small>{product.sku}</small>
                      </div>
                      <span className="badge badge-warning">
                        {fmt.number(product.quantity)} / {fmt.number(product.min_stock)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="cell-muted" style={{ padding: '8px 0' }}>
                  {t('dash.noLowStock')}
                </p>
              )}
            </Card>
          </div>

          <div className="grid-2">
            <Card
              title={t('dash.recent')}
              actions={
                <Link to="/stock?tab=history" className="btn btn-ghost btn-sm">
                  {t('dash.viewAll')}
                  <Icon name="arrowRight" size={14} />
                </Link>
              }
            >
              {loading ? (
                <div className="table-skeleton">
                  <div className="skeleton" style={{ height: 14 }} />
                  <div className="skeleton" style={{ height: 14 }} />
                  <div className="skeleton" style={{ height: 14 }} />
                </div>
              ) : data?.recent?.length ? (
                <div className="list">
                  {data.recent.map((row) => (
                    <div className="list-row" key={row.id}>
                      <MovementBadge type={row.type} />
                      <div className="list-main">
                        <strong>{row.product_name}</strong>
                        <small>
                          {row.warehouse_name} · {fmt.dateTime(row.created_at)}
                        </small>
                      </div>
                      <div className="list-side">
                        {row.quantity > 0 ? '+' : ''}
                        {fmt.number(row.quantity)} {fmt.unit(row.unit)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="cell-muted" style={{ padding: '8px 0' }}>
                  {t('stock.movementsEmpty')}
                </p>
              )}
            </Card>

            <Card title={t('dash.byWarehouse')}>
              {loading ? (
                <div className="table-skeleton">
                  <div className="skeleton" style={{ height: 14 }} />
                  <div className="skeleton" style={{ height: 14 }} />
                </div>
              ) : (
                <div>
                  {(() => {
                    const rows = data?.byWarehouse || [];
                    const max = Math.max(1, ...rows.map((row) => row.units));
                    return rows.map((row) => (
                      <div className="warehouse-bar" key={row.id}>
                        <div className="warehouse-bar-head">
                          <strong>{row.name}</strong>
                          <span className="cell-muted">
                            {fmt.number(row.units)} · {fmt.money(row.value)}
                          </span>
                        </div>
                        <div className="warehouse-bar-track">
                          <div
                            className="warehouse-bar-fill"
                            style={{ width: `${Math.max(3, (row.units / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
