import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n.jsx';
import { useSession } from '../session.jsx';
import { useApi } from '../hooks.js';
import { PageHeader } from '../ui/index.jsx';
import OperationForm from '../components/stock/OperationForm.jsx';
import StocktakeForm from '../components/stock/StocktakeForm.jsx';
import LevelsTable from '../components/stock/LevelsTable.jsx';
import HistoryTable from '../components/stock/HistoryTable.jsx';

const TABS = [
  { key: 'receive', label: 'stock.tab.receive', perm: 'stock.write' },
  { key: 'issue', label: 'stock.tab.issue', perm: 'stock.write' },
  { key: 'transfer', label: 'stock.tab.transfer', perm: 'stock.write' },
  { key: 'stocktake', label: 'stock.tab.stocktake', perm: 'stock.write' },
  { key: 'levels', label: 'stock.tab.levels' },
  { key: 'history', label: 'stock.tab.history' },
];

export default function Stock() {
  const { t } = useI18n();
  const { can } = useSession();
  const [params, setParams] = useSearchParams();
  const warehouses = useApi('/warehouses');

  const available = TABS.filter((tab) => !tab.perm || can(tab.perm));
  const requested = params.get('tab');
  const active = available.some((tab) => tab.key === requested) ? requested : available[0]?.key || 'levels';

  const setTab = (key) => {
    const next = new URLSearchParams(params);
    next.set('tab', key);
    setParams(next, { replace: true });
  };

  const items = warehouses.data?.items || [];

  return (
    <div className="page">
      <PageHeader title={t('stock.title')} subtitle={t('stock.subtitle')} />

      <div className="tabs" role="tablist" aria-label={t('stock.title')}>
        {available.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active === tab.key}
            className={`tab ${active === tab.key ? 'tab-active' : ''}`}
            onClick={() => setTab(tab.key)}
          >
            {t(tab.label)}
          </button>
        ))}
      </div>

      <div key={active}>
        {active === 'receive' ? <OperationForm mode="receive" warehouses={items} /> : null}
        {active === 'issue' ? <OperationForm mode="issue" warehouses={items} /> : null}
        {active === 'transfer' ? <OperationForm mode="transfer" warehouses={items} /> : null}
        {active === 'stocktake' ? <StocktakeForm warehouses={items} /> : null}
        {active === 'levels' ? <LevelsTable warehouses={items} /> : null}
        {active === 'history' ? <HistoryTable warehouses={items} /> : null}
      </div>
    </div>
  );
}
