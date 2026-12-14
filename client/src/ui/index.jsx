import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './icons.jsx';
import { useI18n } from '../i18n.jsx';

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  loading = false,
  type = 'button',
  className = '',
  ...rest
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} btn-${size} ${className}`}
      disabled={rest.disabled || loading}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={size === 'sm' ? 15 : 17} /> : null}
      {children ? <span>{children}</span> : null}
    </button>
  );
}

export function IconButton({ icon, label, variant = 'ghost', size = 'md', ...rest }) {
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size} btn-icon`}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon name={icon} size={size === 'sm' ? 15 : 17} />
    </button>
  );
}

export function Field({ label, hint, error, required, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label ? (
        <span className="field-label">
          {label}
          {required ? <span className="field-required">*</span> : null}
        </span>
      ) : null}
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Input({ className = '', ...rest }) {
  return <input className={`input ${className}`} {...rest} />;
}

export function Textarea({ className = '', ...rest }) {
  return <textarea className={`input textarea ${className}`} {...rest} />;
}

export function Select({ className = '', children, ...rest }) {
  return (
    <select className={`input select ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function Card({ children, className = '', title, subtitle, actions, padded = true }) {
  return (
    <section className={`card ${padded ? 'card-padded' : ''} ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title ? <h2 className="card-title">{title}</h2> : null}
            {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="card-actions">{actions}</div> : null}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}

export function Badge({ tone = 'neutral', children, className = '' }) {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>;
}

export function Skeleton({ width = '100%', height = 14, radius = 6, className = '' }) {
  return (
    <span
      className={`skeleton ${className}`}
      style={{ width, height, borderRadius: radius, display: 'block' }}
    />
  );
}

export function EmptyState({ icon = 'box', title, hint, action }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={22} />
      </span>
      <p className="empty-title">{title}</p>
      {hint ? <p className="empty-hint">{hint}</p> : null}
      {action}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', labelledBy }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => ref.current?.focus(), 20);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
      clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <div
        className={`modal modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy || titleId}
        tabIndex={-1}
        ref={ref}
      >
        <header className="modal-head">
          <div>
            <h2 className="modal-title" id={titleId}>
              {title}
            </h2>
            {subtitle ? <p className="modal-subtitle">{subtitle}</p> : null}
          </div>
          <IconButton icon="close" label="close" onClick={onClose} />
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel, danger = true, busy = false, onConfirm, onClose }) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title || t('action.confirm')}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {cancelLabel || t('action.cancel')}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>
            {confirmLabel || t('action.confirm')}
          </Button>
        </>
      }
    >
      <p className="confirm-text">{message}</p>
    </Modal>
  );
}

export function DataTable({ columns, rows, loading, empty, rowKey, onRowClick, minWidth = 720 }) {
  if (loading) {
    return (
      <div className="table-wrap">
        <div className="table-skeleton">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} height={18} />
          ))}
        </div>
      </div>
    );
  }
  if (!rows?.length) {
    return <EmptyState title={empty} icon="box" />;
  }
  return (
    <div className="table-wrap">
      <table className="table" style={{ minWidth }}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                style={{ textAlign: column.align || 'left', width: column.width }}
                className={column.className || ''}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={rowKey ? rowKey(row) : row.id ?? index}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={onRowClick ? 'row-clickable' : ''}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  data-label={column.label || ''}
                  style={{ textAlign: column.align || 'left' }}
                  className={column.className || ''}
                >
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, total, limit, onChange }) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil((total || 0) / (limit || 1)));
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <span className="pagination-info">
        {t('label.page')} {page} {t('label.of')} {pages} · {total}
      </span>
      <div className="pagination-buttons">
        <IconButton icon="chevronLeft" label="prev" disabled={page <= 1} onClick={() => onChange(page - 1)} />
        <IconButton icon="chevronRight" label="next" disabled={page >= pages} onClick={() => onChange(page + 1)} />
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = 'brand', delta }) {
  return (
    <div className={`stat stat-${tone}`}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon ? (
          <span className="stat-icon">
            <Icon name={icon} size={17} />
          </span>
        ) : null}
      </div>
      <div className="stat-value">{value}</div>
      {hint || delta ? <div className="stat-hint">{delta ? <span className={`stat-delta stat-delta-${tone}`}>{delta}</span> : null}{hint}</div> : null}
    </div>
  );
}

/** Two-series bar chart (inbound / outbound) with no chart dependency. */
export function MovementChart({ data = [] }) {
  const { fmt } = useI18n();
  const max = Math.max(1, ...data.flatMap((d) => [d.inbound, d.outbound]));
  if (!data.length) return null;
  return (
    <div className="chart">
      <div className="chart-bars">
        {data.map((day, index) => (
          <div
            className="chart-group"
            key={day.day}
            title={`${fmt.date(day.day)} · +${day.inbound} / −${day.outbound}`}
          >
            <div className="chart-stack">
              <span className="chart-bar chart-bar-in" style={{ height: `${Math.max(2, (day.inbound / max) * 100)}%` }} />
              <span className="chart-bar chart-bar-out" style={{ height: `${Math.max(2, (day.outbound / max) * 100)}%` }} />
            </div>
            <span className="chart-label">{index % 3 === 0 ? day.day.slice(8) : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
