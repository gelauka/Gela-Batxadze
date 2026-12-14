import { receiveOrIssue } from './stock.js';

const DEMO_WAREHOUSE = { code: 'DEMO', name: 'სადემონსტრაციო საწყობი', address: 'დემო ქუჩა 1' };

const DEMO_PRODUCTS = [
  ['DEMO-001', 'ლეპტოპი Pro 14', 'ელექტრონიკა', 'pcs', 4, 1850, 2290],
  ['DEMO-002', 'უსადენო მაუსი', 'ელექტრონიკა', 'pcs', 10, 28, 49],
  ['DEMO-003', 'მექანიკური კლავიატურა', 'ელექტრონიკა', 'pcs', 8, 95, 149],
  ['DEMO-004', 'მონიტორი 27"', 'ელექტრონიკა', 'pcs', 3, 520, 699],
  ['DEMO-005', 'ქაღალდი A4 500 ფურცელი', 'საოფისე', 'pack', 20, 9.5, 14],
  ['DEMO-006', 'ტონერი HP 26A', 'საოფისე', 'pcs', 5, 120, 175],
  ['DEMO-007', 'საკანცელარიო ნაკრები', 'საოფისე', 'box', 12, 18, 29],
  ['DEMO-008', 'ყავა 1 კგ', 'საკვები', 'kg', 6, 32, 45],
  ['DEMO-009', 'ჩაი შავი 500გ', 'საკვები', 'pack', 15, 11, 18],
  ['DEMO-010', 'წყალი 0.5ლ (შეკვრა)', 'საკვები', 'pack', 24, 6, 9],
  ['DEMO-011', 'საწმენდი საშუალება', 'ჰიგიენა', 'l', 9, 7.5, 12],
  ['DEMO-012', 'ქაღალდის პირსახოცი', 'ჰიგიენა', 'pack', 18, 4.2, 7.5],
];

const DEMO_SUPPLIERS = [
  ['დემო ტექნიკა შპს', 'ნიკა ბერიძე', '+995 322 000 001', 'sales@demo-tech.ge'],
  ['დემო ოფისი შპს', 'თამარ კაპანაძე', '+995 322 000 002', 'order@demo-office.ge'],
  ['დემო პროდუქტი შპს', 'ლევან ჯაფარიძე', '+995 322 000 003', 'info@demo-food.ge'],
];

/**
 * Demo rows are flagged with is_demo = 1 and live in their own warehouse, so they
 * can be wiped in one action and never blend into real stock.
 */
export function loadDemo(db, user) {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM products WHERE is_demo = 1').get().c;
  if (existing > 0) return { created: false, message: 'დემო მონაცემები უკვე ჩატვირთულია' };

  const run = db.transaction(() => {
    const warehouseInfo = db
      .prepare('INSERT INTO warehouses (code, name, address, is_default, is_demo) VALUES (?, ?, ?, 0, 1)')
      .run(DEMO_WAREHOUSE.code, DEMO_WAREHOUSE.name, DEMO_WAREHOUSE.address);
    const warehouseId = Number(warehouseInfo.lastInsertRowid);

    const insertProduct = db.prepare(
      `INSERT INTO products (sku, barcode, name, category, unit, min_stock, cost_price, sale_price, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const productIds = [];
    DEMO_PRODUCTS.forEach(([sku, name, category, unit, minStock, cost, sale], index) => {
      const info = insertProduct.run(
        sku,
        `46000000000${String(index + 10).padStart(2, '0')}`,
        name,
        category,
        unit,
        minStock,
        cost,
        sale
      );
      productIds.push(Number(info.lastInsertRowid));
    });

    const insertSupplier = db.prepare(
      'INSERT INTO suppliers (name, contact_person, phone, email, is_demo) VALUES (?, ?, ?, ?, 1)'
    );
    const supplierIds = DEMO_SUPPLIERS.map(([name, person, phone, email]) =>
      Number(insertSupplier.run(name, person, phone, email).lastInsertRowid)
    );

    // Opening balances for the first eight products.
    receiveOrIssue(db, {
      type: 'in',
      warehouseId,
      lines: productIds.slice(0, 8).map((productId, index) => ({
        productId,
        quantity: [6, 25, 14, 5, 40, 9, 20, 12][index] || 10,
        unitCost: DEMO_PRODUCTS[index][5],
      })),
      reference: 'DEMO-OPEN',
      note: 'სადემონსტრაციო საწყისი ნაშთი',
      user,
    });

    // A couple of issues so the movement history is not empty.
    receiveOrIssue(db, {
      type: 'out',
      warehouseId,
      lines: [
        { productId: productIds[1], quantity: 4 },
        { productId: productIds[4], quantity: 6 },
      ],
      reference: 'DEMO-ISSUE',
      note: 'სადემონსტრაციო გაცემა',
      user,
    });

    const order = db
      .prepare(
        `INSERT INTO purchase_orders (number, supplier_id, warehouse_id, status, note, total, user_id, is_demo)
         VALUES (?, ?, ?, 'ordered', 'სადემონსტრაციო შეკვეთა', ?, ?, 1)`
      )
      .run(`DEMO-PO-${Date.now().toString(36).toUpperCase()}`, supplierIds[0], warehouseId, 1250, user.id);
    const insertItem = db.prepare(
      'INSERT INTO purchase_order_items (order_id, product_id, quantity, unit_cost) VALUES (?, ?, ?, ?)'
    );
    insertItem.run(order.lastInsertRowid, productIds[0], 1, 1850);
    insertItem.run(order.lastInsertRowid, productIds[3], 2, 520);

    return { warehouseId, products: productIds.length, suppliers: supplierIds.length };
  });

  return { created: true, ...run() };
}

export function purgeDemo(db) {
  const run = db.transaction(() => {
    db.prepare(
      'DELETE FROM purchase_order_items WHERE order_id IN (SELECT id FROM purchase_orders WHERE is_demo = 1)'
    ).run();
    const orders = db.prepare('DELETE FROM purchase_orders WHERE is_demo = 1').run().changes;
    const movements = db
      .prepare(
        'DELETE FROM movements WHERE is_demo = 1 OR product_id IN (SELECT id FROM products WHERE is_demo = 1)'
      )
      .run().changes;
    db.prepare(
      'DELETE FROM stock WHERE product_id IN (SELECT id FROM products WHERE is_demo = 1) OR warehouse_id IN (SELECT id FROM warehouses WHERE is_demo = 1)'
    ).run();
    const products = db.prepare('DELETE FROM products WHERE is_demo = 1').run().changes;
    const suppliers = db.prepare('DELETE FROM suppliers WHERE is_demo = 1').run().changes;
    const warehouses = db.prepare('DELETE FROM warehouses WHERE is_demo = 1').run().changes;
    return { orders, movements, products, suppliers, warehouses };
  });
  return run();
}

export function demoCounts(db) {
  const products = db.prepare('SELECT COUNT(*) AS c FROM products WHERE is_demo = 1').get().c;
  const suppliers = db.prepare('SELECT COUNT(*) AS c FROM suppliers WHERE is_demo = 1').get().c;
  const orders = db.prepare('SELECT COUNT(*) AS c FROM purchase_orders WHERE is_demo = 1').get().c;
  return { products, suppliers, orders, loaded: products + suppliers + orders > 0 };
}
