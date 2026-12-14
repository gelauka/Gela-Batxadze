import { badRequest, notFound } from '../http.js';

const nowIso = () => new Date().toISOString();

export function getProduct(db, id) {
  const product = db
    .prepare('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL')
    .get(id);
  if (!product) throw notFound('პროდუქტი ვერ მოიძებნა');
  return product;
}

export function getWarehouse(db, id) {
  const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(id);
  if (!warehouse) throw notFound('საწყობი ვერ მოიძებნა');
  return warehouse;
}

export function currentStock(db, productId, warehouseId) {
  const row = db
    .prepare('SELECT quantity FROM stock WHERE product_id = ? AND warehouse_id = ?')
    .get(productId, warehouseId);
  return row ? row.quantity : 0;
}

/**
 * Apply a signed delta to one (product, warehouse) pair.
 * Refuses to go negative — this is the guard that keeps stock counts truthful.
 */
export function applyDelta(db, productId, warehouseId, delta) {
  const current = currentStock(db, productId, warehouseId);
  const next = current + delta;
  if (next < 0) {
    const product = db.prepare('SELECT name FROM products WHERE id = ?').get(productId);
    throw badRequest(
      `არასაკმარისი მარაგი: ${product?.name || productId} (ხელმისაწვდომია ${current}, მოთხოვნილია ${Math.abs(delta)})`
    );
  }
  db.prepare(
    `INSERT INTO stock (product_id, warehouse_id, quantity, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(product_id, warehouse_id)
     DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at`
  ).run(productId, warehouseId, next, nowIso());
  return next;
}

function insertMovement(db, data) {
  const info = db
    .prepare(
      `INSERT INTO movements (type, product_id, warehouse_id, quantity, unit_cost, reference, note, user_id, user_name, is_demo)
       VALUES (@type, @product_id, @warehouse_id, @quantity, @unit_cost, @reference, @note, @user_id, @user_name, @is_demo)`
    )
    .run(data);
  return Number(info.lastInsertRowid);
}

/**
 * Receive (in) or issue (out) several products at once, atomically.
 * Either every line lands or none does.
 */
export function receiveOrIssue(db, { type, warehouseId, lines, reference, note, user }) {
  if (!['in', 'out'].includes(type)) throw badRequest('ოპერაციის ტიპი არასწორია');
  if (!lines?.length) throw badRequest('მიუთითეთ მინიმუმ ერთი პროდუქტი');
  const warehouse = getWarehouse(db, warehouseId);
  const run = db.transaction(() => {
    const created = [];
    for (const line of lines) {
      const product = getProduct(db, line.productId);
      const quantity = Number(line.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw badRequest('რაოდენობა უნდა იყოს დადებითი მთელი რიცხვი');
      }
      const delta = type === 'in' ? quantity : -quantity;
      const balance = applyDelta(db, product.id, warehouse.id, delta);
      const id = insertMovement(db, {
        type,
        product_id: product.id,
        warehouse_id: warehouse.id,
        quantity: delta,
        unit_cost: line.unitCost == null ? null : Number(line.unitCost),
        reference: reference || null,
        note: note || null,
        user_id: user.id,
        user_name: user.name,
        is_demo: product.is_demo || warehouse.is_demo ? 1 : 0,
      });
      if (type === 'in' && line.unitCost != null && Number(line.unitCost) > 0) {
        db.prepare('UPDATE products SET cost_price = ?, updated_at = ? WHERE id = ?').run(
          Number(line.unitCost),
          nowIso(),
          product.id
        );
      }
      created.push({ id, productId: product.id, quantity: delta, balance });
    }
    return created;
  });
  return run();
}

/** Move stock between warehouses: two linked movements per line, same reference. */
export function transferStock(db, { fromWarehouseId, toWarehouseId, lines, note, user }) {
  if (!lines?.length) throw badRequest('მიუთითეთ მინიმუმ ერთი პროდუქტი');
  if (Number(fromWarehouseId) === Number(toWarehouseId)) {
    throw badRequest('საწყობები ერთმანეთს არ უნდა ემთხვეოდეს');
  }
  const from = getWarehouse(db, fromWarehouseId);
  const to = getWarehouse(db, toWarehouseId);
  const reference = `TR-${Date.now().toString(36).toUpperCase()}`;
  const run = db.transaction(() => {
    const created = [];
    for (const line of lines) {
      const product = getProduct(db, line.productId);
      const quantity = Number(line.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw badRequest('რაოდენობა უნდა იყოს დადებითი მთელი რიცხვი');
      }
      const outBalance = applyDelta(db, product.id, from.id, -quantity);
      const inBalance = applyDelta(db, product.id, to.id, quantity);
      const base = {
        product_id: product.id,
        quantity,
        unit_cost: null,
        reference,
        note: note || null,
        user_id: user.id,
        user_name: user.name,
        is_demo: product.is_demo ? 1 : 0,
      };
      const outId = insertMovement(db, {
        ...base,
        type: 'transfer_out',
        warehouse_id: from.id,
        quantity: -quantity,
      });
      const inId = insertMovement(db, {
        ...base,
        type: 'transfer_in',
        warehouse_id: to.id,
      });
      created.push({
        productId: product.id,
        quantity,
        fromBalance: outBalance,
        toBalance: inBalance,
        movementIds: [outId, inId],
      });
    }
    return { reference, created };
  });
  return run();
}

/**
 * Stock count: set each counted product to the counted quantity and record the
 * difference as an adjustment movement, so nothing changes silently.
 */
export function stocktake(db, { warehouseId, lines, note, user }) {
  if (!lines?.length) throw badRequest('მიუთითეთ მინიმუმ ერთი პროდუქტი');
  const warehouse = getWarehouse(db, warehouseId);
  const run = db.transaction(() => {
    const adjustments = [];
    let unchanged = 0;
    for (const line of lines) {
      const product = getProduct(db, line.productId);
      const counted = Number(line.counted);
      if (!Number.isInteger(counted) || counted < 0) {
        throw badRequest('დათვლილი რაოდენობა უნდა იყოს არაუარყოფითი მთელი რიცხვი');
      }
      const current = currentStock(db, product.id, warehouse.id);
      const delta = counted - current;
      if (delta === 0) {
        unchanged += 1;
        continue;
      }
      db.prepare(
        `INSERT INTO stock (product_id, warehouse_id, quantity, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(product_id, warehouse_id)
         DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at`
      ).run(product.id, warehouse.id, counted, nowIso());
      const id = insertMovement(db, {
        type: 'adjust',
        product_id: product.id,
        warehouse_id: warehouse.id,
        quantity: delta,
        unit_cost: null,
        reference: `INV-${Date.now().toString(36).toUpperCase()}`,
        note: note || null,
        user_id: user.id,
        user_name: user.name,
        is_demo: product.is_demo || warehouse.is_demo ? 1 : 0,
      });
      adjustments.push({ id, productId: product.id, from: current, to: counted, delta });
    }
    return { adjusted: adjustments.length, unchanged, adjustments };
  });
  return run();
}
