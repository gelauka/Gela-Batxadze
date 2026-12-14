import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSession } from '../session.jsx';
import { useI18n } from '../i18n.jsx';
import Icon from '../ui/icons.jsx';
import ChangePasswordModal from '../components/ChangePasswordModal.jsx';

const NAV = [
  {
    section: 'nav.section.main',
    items: [{ to: '/', label: 'nav.dashboard', icon: 'dashboard', perm: 'dashboard.view', end: true }],
  },
  {
    section: 'nav.section.operations',
    items: [
      { to: '/products', label: 'nav.products', icon: 'box', perm: 'products.view' },
      { to: '/stock', label: 'nav.stock', icon: 'layers', perm: 'stock.view' },
      { to: '/warehouses', label: 'nav.warehouses', icon: 'warehouse', perm: 'warehouses.view' },
      { to: '/suppliers', label: 'nav.suppliers', icon: 'truck', perm: 'suppliers.view' },
      { to: '/purchases', label: 'nav.purchases', icon: 'cart', perm: 'purchases.view' },
    ],
  },
  {
    section: 'nav.section.admin',
    items: [
      { to: '/employees', label: 'nav.employees', icon: 'users', perm: 'users.view' },
      { to: '/reports', label: 'nav.reports', icon: 'chart', perm: 'reports.view' },
      { to: '/audit', label: 'nav.audit', icon: 'history', perm: 'audit.view' },
      { to: '/settings', label: 'nav.settings', icon: 'settings', perm: 'settings.manage' },
    ],
  },
];

const MOBILE_TABS = [
  { to: '/', label: 'nav.dashboard', icon: 'dashboard', end: true, perm: 'dashboard.view' },
  { to: '/products', label: 'nav.products', icon: 'box', perm: 'products.view' },
  { to: '/stock', label: 'nav.stock', icon: 'layers', perm: 'stock.view' },
  { to: '/purchases', label: 'nav.purchases', icon: 'cart', perm: 'purchases.view' },
];

export default function AppShell() {
  const { user, can, logout } = useSession();
  const { t, lang, setLang } = useI18n();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const location = useLocation();
  const menuRef = useRef(null);

  const isTabRoute = MOBILE_TABS.some((tab) =>
    tab.end ? location.pathname === tab.to : location.pathname.startsWith(tab.to)
  );

  const current = NAV.flatMap((group) => group.items).find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  useEffect(() => {
    setDrawer(false);
    setMenu(false);
  }, [location.pathname]);

  useEffect(() => {
    const onClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenu(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    if (user?.mustChangePassword) setPwdOpen(true);
  }, [user?.mustChangePassword]);

  return (
    <div className={`shell ${drawer ? 'shell-drawer-open' : ''}`}>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-brand">
          <span className="brand-mark">SF</span>
          <span className="brand-text">
            <strong>{t('app.name')}</strong>
            <small>{t('app.tagline')}</small>
          </span>
        </div>

        <nav className="sidebar-nav">
          {NAV.map((group) => {
            const items = group.items.filter((item) => can(item.perm));
            if (!items.length) return null;
            return (
              <div className="nav-group" key={group.section}>
                <span className="nav-section">{t(group.section)}</span>
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
                  >
                    <Icon name={item.icon} size={18} />
                    <span>{t(item.label)}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-user">
            <span className="avatar">{user?.name?.slice(0, 1)?.toUpperCase() || 'U'}</span>
            <span className="sidebar-user-text">
              <strong>{user?.name}</strong>
              <small>{t(`emp.role.${user?.role}`)}</small>
            </span>
          </div>
        </div>
      </aside>

      <div className="sidebar-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <span className="topbar-brand" aria-hidden="true">
              <span className="brand-mark brand-mark-sm">SF</span>
            </span>
            <span className="topbar-title">{current ? t(current.label) : t('app.name')}</span>
          </div>
          <div className="topbar-right">
            <div className="lang-switch" role="group" aria-label="Language">
              <button
                type="button"
                className={lang === 'ka' ? 'active' : ''}
                onClick={() => setLang('ka')}
              >
                ქარ
              </button>
              <button
                type="button"
                className={lang === 'en' ? 'active' : ''}
                onClick={() => setLang('en')}
              >
                ENG
              </button>
            </div>

            <div className="user-menu" ref={menuRef}>
              <button
                type="button"
                className="user-trigger"
                onClick={() => setMenu((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={menu}
              >
                <span className="avatar avatar-sm">{user?.name?.slice(0, 1)?.toUpperCase() || 'U'}</span>
                <span className="user-trigger-text">
                  <strong>{user?.name}</strong>
                  <small>{t(`emp.role.${user?.role}`)}</small>
                </span>
                <Icon name="chevronDown" size={15} />
              </button>
              {menu ? (
                <div className="user-dropdown" role="menu">
                  <div className="user-dropdown-head">
                    <strong>{user?.name}</strong>
                    <small>{user?.email}</small>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      setPwdOpen(true);
                    }}
                  >
                    <Icon name="lock" size={16} />
                    {t('pwd.title')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      logout();
                    }}
                  >
                    <Icon name="logout" size={16} />
                    {t('action.logout')}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {user?.mustChangePassword ? (
          <div className="banner">
            <Icon name="alert" size={16} />
            <span>{t('pwd.mustChange')}</span>
            <button type="button" onClick={() => setPwdOpen(true)}>
              {t('pwd.title')}
            </button>
          </div>
        ) : null}

        <main className="content">
          <Outlet />
        </main>
      </div>

      <nav className="tabbar" aria-label="Main navigation">
        {MOBILE_TABS.filter((tab) => can(tab.perm)).map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item-active' : ''}`}
          >
            <Icon name={tab.icon} size={20} />
            <span>{t(tab.label)}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`tabbar-item ${isTabRoute ? '' : 'tabbar-item-active'}`}
          onClick={() => setDrawer(true)}
        >
          <Icon name="menu" size={20} />
          <span>{t('nav.more')}</span>
        </button>
      </nav>

      <ChangePasswordModal open={pwdOpen} onClose={() => setPwdOpen(false)} forced={Boolean(user?.mustChangePassword)} />
    </div>
  );
}
