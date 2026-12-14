import React, { useEffect, useRef, useState } from 'react';
import { api, qs } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useDebounced } from '../hooks.js';
import { Input } from '../ui/index.jsx';
import Icon from '../ui/icons.jsx';

/**
 * Product search + barcode scan. Typing searches by name/SKU/barcode;
 * pressing Enter with a full barcode adds that exact product.
 */
export default function ProductPicker({ onPick, placeholder, autoFocus = false }) {
  const { t, fmt } = useI18n();
  const [term, setTerm] = useState('');
  const debounced = useDebounced(term, 240);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    if (!debounced.trim()) {
      setItems([]);
      return undefined;
    }
    let alive = true;
    api
      .get(`/products${qs({ search: debounced.trim(), limit: 8 })}`)
      .then((data) => {
        if (alive) setItems(data.items || []);
      })
      .catch(() => {
        if (alive) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, [debounced]);

  useEffect(() => {
    const onClick = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const pick = (product) => {
    onPick?.(product);
    setTerm('');
    setItems([]);
    setOpen(false);
    setNote('');
  };

  const onKeyDown = async (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const code = term.trim();
    if (!code) return;
    if (items.length === 1) {
      pick(items[0]);
      return;
    }
    try {
      const result = await api.get(`/products/lookup${qs({ code })}`);
      pick(result.product);
    } catch (err) {
      setNote(err.status === 404 ? t('products.notFound') : err.message);
    }
  };

  return (
    <div className="picker" ref={boxRef}>
      <div className="search-field">
        <Icon name="scan" size={16} />
        <Input
          value={term}
          autoFocus={autoFocus}
          onChange={(event) => {
            setTerm(event.target.value);
            setOpen(true);
            setNote('');
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder || t('stock.searchProduct')}
          aria-label={t('stock.searchProduct')}
        />
      </div>
      {note ? <p className="field-error" style={{ marginTop: 4 }}>{note}</p> : null}
      {open && items.length ? (
        <div className="picker-list" role="listbox">
          {items.map((product) => (
            <button
              key={product.id}
              type="button"
              className="picker-item"
              role="option"
              aria-selected="false"
              onClick={() => pick(product)}
            >
              <span className="picker-main">
                <strong>{product.name}</strong>
                <small>
                  {product.sku}
                  {product.barcode ? ` · ${product.barcode}` : ''}
                </small>
              </span>
              <span className="picker-side">
                {fmt.number(product.total_quantity)} {fmt.unit(product.unit)}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
