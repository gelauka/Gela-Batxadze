import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import path from 'node:path';
import os from 'node:os';

const dbFile = path.join(os.tmpdir(), `stock-test-${Date.now()}.db`);
process.env.DB_PATH = dbFile;
process.env.ADMIN_EMAIL = 'admin@test.local';
process.env.ADMIN_PASSWORD = 'Secret123!';

const { createApp } = await import('../src/app.js');
const { closeDb, getDb } = await import('../src/db.js');

const app = createApp();
const json = { 'x-requested-with': 'XMLHttpRequest' };

/** supertest needs an explicit parser for binary download responses. */
const binaryParser = (res, callback) => {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

const admin = request.agent(app);
const operator = request.agent(app);

let warehouseId;
let productA;
let productB;
let supplierId;

beforeAll(async () => {
  const res = await admin
    .post('/api/auth/login')
    .set(json)
    .send({ email: 'admin@test.local', password: 'Secret123!' });
  expect(res.status).toBe(200);
  expect(res.body.permissions).toContain('*');
});

afterAll(() => {
  closeDb();
});

describe('authentication', () => {
  it('rejects unauthenticated access', async () => {
    const res = await request(app).get('/api/products').set(json);
    expect(res.status).toBe(401);
  });

  it('rejects a wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set(json)
      .send({ email: 'admin@test.local', password: 'nope' });
    expect(res.status).toBe(401);
  });

  it('rejects a mutation without the CSRF header', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'Secret123!' });
    expect(res.status).toBe(403);
  });

  it('returns the current user', async () => {
    const res = await admin.get('/api/auth/me').set(json);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('admin@test.local');
  });

  it('creates an account through self-registration as a viewer', async () => {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/register')
      .set(json)
      .send({ name: 'ახალი მომხმარებელი', email: 'signup@test.local', password: 'Signup123!' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('viewer');
    expect(res.body.permissions).toContain('stock.view');

    const me = await agent.get('/api/auth/me').set(json);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('signup@test.local');
  });

  it('rejects a duplicate e-mail and a short password on registration', async () => {
    const dup = await request(app)
      .post('/api/auth/register')
      .set(json)
      .send({ name: 'ახალი მომხმარებელი', email: 'signup@test.local', password: 'Signup123!' });
    expect(dup.status).toBe(409);

    const short = await request(app)
      .post('/api/auth/register')
      .set(json)
      .send({ name: 'ახალი მომხმარებელი', email: 'other@test.local', password: '123' });
    expect(short.status).toBe(400);
  });
});

describe('warehouses and products', () => {
  it('creates a warehouse', async () => {
    const res = await admin
      .post('/api/warehouses')
      .set(json)
      .send({ code: 'wh2', name: 'სატესტო საწყობი', address: 'თბილისი' });
    expect(res.status).toBe(201);
    expect(res.body.warehouse.code).toBe('WH2');
    warehouseId = res.body.warehouse.id;
  });

  it('creates products', async () => {
    const a = await admin
      .post('/api/products')
      .set(json)
      .send({ sku: 'A-1', name: 'პროდუქტი A', barcode: '1111111111111', minStock: 5, costPrice: 10, salePrice: 15 });
    expect(a.status).toBe(201);
    productA = a.body.product;

    const b = await admin
      .post('/api/products')
      .set(json)
      .send({ sku: 'B-1', name: 'პროდუქტი B', unit: 'kg', costPrice: 4.5 });
    expect(b.status).toBe(201);
    productB = b.body.product;
  });

  it('rejects a duplicate SKU', async () => {
    const res = await admin.post('/api/products').set(json).send({ sku: 'A-1', name: 'დუბლიკატი' });
    expect(res.status).toBe(409);
  });

  it('validates required fields', async () => {
    const res = await admin.post('/api/products').set(json).send({ name: 'უკოდო' });
    expect(res.status).toBe(400);
    expect(res.body.fields.sku).toBeTruthy();
  });

  it('finds a product by barcode', async () => {
    const res = await admin.get('/api/products/lookup?code=1111111111111').set(json);
    expect(res.status).toBe(200);
    expect(res.body.product.sku).toBe('A-1');
  });

  it('searches products', async () => {
    const res = await admin.get('/api/products?search=A-1').set(json);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
  });

  it('updates a product', async () => {
    const res = await admin.patch(`/api/products/${productB.id}`).set(json).send({ salePrice: 9.5 });
    expect(res.status).toBe(200);
    expect(res.body.product.sale_price).toBe(9.5);
  });
});

describe('stock operations', () => {
  it('receives stock', async () => {
    const res = await admin
      .post('/api/stock/movements')
      .set(json)
      .send({
        type: 'in',
        warehouseId: 1,
        reference: 'INV-1',
        lines: [
          { productId: productA.id, quantity: 10, unitCost: 11 },
          { productId: productB.id, quantity: 4, unitCost: 5 },
        ],
      });
    expect(res.status).toBe(201);
    expect(res.body.created).toBe(2);
    expect(res.body.lines[0].balance).toBe(10);
  });

  it('updates the product cost price from a receipt', async () => {
    const res = await admin.get(`/api/products/${productA.id}`).set(json);
    expect(res.status).toBe(200);
    expect(res.body.product.cost_price).toBe(11);
    expect(res.body.product.total_quantity).toBe(10);
  });

  it('issues stock', async () => {
    const res = await admin
      .post('/api/stock/movements')
      .set(json)
      .send({ type: 'out', warehouseId: 1, lines: [{ productId: productA.id, quantity: 3 }] });
    expect(res.status).toBe(201);
    expect(res.body.lines[0].balance).toBe(7);
  });

  it('refuses to issue more than is available', async () => {
    const res = await admin
      .post('/api/stock/movements')
      .set(json)
      .send({ type: 'out', warehouseId: 1, lines: [{ productId: productA.id, quantity: 999 }] });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('მარაგი');
  });

  it('rolls the whole batch back when one line fails', async () => {
    const before = await admin.get('/api/stock?warehouseId=1').set(json);
    const beforeQty = before.body.items.find((row) => row.product_id === productB.id)?.quantity;
    const res = await admin
      .post('/api/stock/movements')
      .set(json)
      .send({
        type: 'out',
        warehouseId: 1,
        lines: [
          { productId: productB.id, quantity: 1 },
          { productId: productA.id, quantity: 99999 },
        ],
      });
    expect(res.status).toBe(400);
    const after = await admin.get('/api/stock?warehouseId=1').set(json);
    const afterQty = after.body.items.find((row) => row.product_id === productB.id)?.quantity;
    expect(afterQty).toBe(beforeQty);
  });

  it('transfers between warehouses', async () => {
    const res = await admin
      .post('/api/stock/transfers')
      .set(json)
      .send({ fromWarehouseId: 1, toWarehouseId: warehouseId, lines: [{ productId: productA.id, quantity: 2 }] });
    expect(res.status).toBe(201);
    expect(res.body.created[0].fromBalance).toBe(5);
    expect(res.body.created[0].toBalance).toBe(2);
  });

  it('rejects a transfer to the same warehouse', async () => {
    const res = await admin
      .post('/api/stock/transfers')
      .set(json)
      .send({ fromWarehouseId: 1, toWarehouseId: 1, lines: [{ productId: productA.id, quantity: 1 }] });
    expect(res.status).toBe(400);
  });

  it('records a stock count adjustment', async () => {
    const res = await admin
      .post('/api/stock/stocktakes')
      .set(json)
      .send({ warehouseId: 1, lines: [{ productId: productA.id, counted: 4 }] });
    expect(res.status).toBe(201);
    expect(res.body.adjusted).toBe(1);
    expect(res.body.adjustments[0]).toMatchObject({ from: 5, to: 4, delta: -1 });
  });

  it('records a count with no difference as unchanged', async () => {
    const res = await admin
      .post('/api/stock/stocktakes')
      .set(json)
      .send({ warehouseId: 1, lines: [{ productId: productA.id, counted: 4 }] });
    expect(res.status).toBe(201);
    expect(res.body.adjusted).toBe(0);
    expect(res.body.unchanged).toBe(1);
  });

  it('refuses to delete a product that still has stock', async () => {
    const res = await admin.delete(`/api/products/${productA.id}`).set(json);
    expect(res.status).toBe(400);
  });
});

describe('low stock alerts', () => {
  it('lists products under their minimum on the dashboard and in reports', async () => {
    await admin.patch(`/api/products/${productA.id}`).set(json).send({ minStock: 50 });

    const dash = await admin.get('/api/dashboard').set(json);
    expect(dash.body.stats.lowStockCount).toBe(1);
    expect(dash.body.lowStock).toHaveLength(1);
    expect(dash.body.lowStock[0].sku).toBe('A-1');

    const filtered = await admin.get('/api/products?low=1').set(json);
    expect(filtered.body.items.map((item) => item.sku)).toEqual(['A-1']);

    const report = await admin.get('/api/reports/low-stock').set(json);
    expect(report.body.rows).toHaveLength(1);
    expect(report.body.rows[0].quantity).toBe(6);

    await admin.patch(`/api/products/${productA.id}`).set(json).send({ minStock: 5 });
    const cleared = await admin.get('/api/dashboard').set(json);
    expect(cleared.body.lowStock).toHaveLength(0);
  });
});

describe('idempotency', () => {
  it('applies a repeated operation once', async () => {
    const key = 'test-key-1';
    const payload = { type: 'in', warehouseId: 1, lines: [{ productId: productB.id, quantity: 5 }] };
    const first = await admin.post('/api/stock/movements').set({ ...json, 'idempotency-key': key }).send(payload);
    expect(first.status).toBe(201);
    const second = await admin.post('/api/stock/movements').set({ ...json, 'idempotency-key': key }).send(payload);
    expect(second.status).toBe(201);
    expect(second.headers['x-idempotent-replay']).toBe('1');

    const stock = await admin.get('/api/stock?warehouseId=1').set(json);
    const row = stock.body.items.find((item) => item.product_id === productB.id);
    // 4 received at the start + 5 received once (the replay must not add again)
    expect(row.quantity).toBe(9);
  });
});

describe('purchases', () => {
  it('creates a supplier', async () => {
    const res = await admin
      .post('/api/suppliers')
      .set(json)
      .send({ name: 'ტესტ მომწოდებელი', phone: '+995 555 000 000' });
    expect(res.status).toBe(201);
    supplierId = res.body.supplier.id;
  });

  it('creates a purchase order', async () => {
    const res = await admin
      .post('/api/purchases')
      .set(json)
      .send({
        supplierId,
        warehouseId: 1,
        status: 'ordered',
        items: [{ productId: productB.id, quantity: 6, unitCost: 4 }],
      });
    expect(res.status).toBe(201);
    expect(res.body.order.number).toMatch(/^PO-\d{4}-\d{4}$/);
    expect(res.body.order.total).toBe(24);
    expect(res.body.order.items).toHaveLength(1);
  });

  it('receives the order into stock once', async () => {
    const list = await admin.get('/api/purchases?status=ordered').set(json);
    const order = list.body.items[0];
    const receive = await admin.post(`/api/purchases/${order.id}/receive`).set(json).send({});
    expect(receive.status).toBe(200);
    expect(receive.body.order.status).toBe('received');

    const stock = await admin.get('/api/stock?warehouseId=1').set(json);
    const row = stock.body.items.find((item) => item.product_id === productB.id);
    expect(row.quantity).toBe(15);

    const again = await admin.post(`/api/purchases/${order.id}/receive`).set(json).send({});
    expect(again.status).toBe(400);
  });
});

describe('permissions', () => {
  it('creates an operator account', async () => {
    const res = await admin
      .post('/api/users')
      .set(json)
      .send({ name: 'ოპერატორი', email: 'op@test.local', password: 'Operator123!', role: 'operator' });
    expect(res.status).toBe(201);
  });

  it('lets the operator log in', async () => {
    const res = await operator
      .post('/api/auth/login')
      .set(json)
      .send({ email: 'op@test.local', password: 'Operator123!' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('operator');
    expect(res.body.user.mustChangePassword).toBe(true);
  });

  it('blocks the operator from deleting a product', async () => {
    const res = await operator.delete(`/api/products/${productB.id}`).set(json);
    expect(res.status).toBe(403);
  });

  it('blocks the operator from creating products', async () => {
    const res = await operator.post('/api/products').set(json).send({ sku: 'X-1', name: 'X' });
    expect(res.status).toBe(403);
  });

  it('allows the operator to receive stock', async () => {
    const res = await operator
      .post('/api/stock/movements')
      .set(json)
      .send({ type: 'in', warehouseId: 1, lines: [{ productId: productA.id, quantity: 1 }] });
    expect(res.status).toBe(201);
  });

  it('blocks the operator from the settings overview', async () => {
    const res = await operator.get('/api/settings/overview').set(json);
    expect(res.status).toBe(403);
  });

  it('prevents disabling the last administrator', async () => {
    const users = await admin.get('/api/users').set(json);
    const self = users.body.items.find((user) => user.email === 'admin@test.local');
    const res = await admin.patch(`/api/users/${self.id}`).set(json).send({ role: 'viewer' });
    expect(res.status).toBe(400);
  });
});

describe('reports and audit', () => {
  it('exports an Excel workbook', async () => {
    const res = await admin
      .get('/api/reports/stock?format=xlsx')
      .set(json)
      .buffer(true)
      .parse(binaryParser);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.body.length).toBeGreaterThan(1000);
  });

  it('exports a PDF', async () => {
    const res = await admin
      .get('/api/reports/movements?format=pdf')
      .set(json)
      .buffer(true)
      .parse(binaryParser);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.body.slice(0, 5).toString()).toBe('%PDF-');
  });

  it('writes every mutation to the audit log', async () => {
    const res = await admin.get('/api/audit?limit=100').set(json);
    expect(res.status).toBe(200);
    const actions = res.body.items.map((item) => item.action);
    expect(actions).toContain('product.create');
    expect(actions).toContain('stock.receive');
    expect(actions).toContain('purchase.receive');
    expect(actions).toContain('login');
  });
});

describe('demo data isolation', () => {
  it('loads demo data without touching real records', async () => {
    const before = await admin.get('/api/settings/overview').set(json);
    const res = await admin.post('/api/settings/demo').set(json).send({});
    expect(res.status).toBe(201);
    const after = await admin.get('/api/settings/overview').set(json);
    expect(after.body.counts.products).toBe(before.body.counts.products + 12);
    expect(after.body.demo.loaded).toBe(true);
  });

  it('purges demo data and keeps real records', async () => {
    const before = await admin.get('/api/settings/overview').set(json);
    const res = await admin.delete('/api/settings/demo').set(json);
    expect(res.status).toBe(200);
    const after = await admin.get('/api/settings/overview').set(json);
    expect(after.body.demo.loaded).toBe(false);
    expect(after.body.counts.products).toBe(before.body.counts.products - 12);
    expect(after.body.counts.products).toBe(2);
  });

  it('keeps stock consistent after the demo purge', async () => {
    const rows = getDb().prepare('SELECT COUNT(*) AS c FROM stock WHERE quantity < 0').get();
    expect(rows.c).toBe(0);
    const real = await admin.get('/api/stock?warehouseId=1').set(json);
    expect(real.body.items.length).toBeGreaterThan(0);
  });
});

describe('backups', () => {
  it('creates and lists a backup', async () => {
    const created = await admin.post('/api/settings/backups').set(json).send({});
    expect(created.status).toBe(201);
    expect(created.body.items.length).toBeGreaterThan(0);
    const listed = await admin.get('/api/settings/backups').set(json);
    expect(listed.body.items[0].name).toMatch(/\.db$/);
  });
});
