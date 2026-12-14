import { forbidden } from './http.js';

/**
 * Role → permission map. Server-side authority: every mutating route checks here,
 * never trusting what the client shows or hides.
 */
export const ROLE_PERMISSIONS = {
  admin: ['*'],
  manager: [
    'dashboard.view',
    'products.view', 'products.write',
    'warehouses.view', 'warehouses.write',
    'stock.view', 'stock.write',
    'suppliers.view', 'suppliers.write',
    'purchases.view', 'purchases.write', 'purchases.receive',
    'reports.view',
    'audit.view',
    'users.view',
  ],
  operator: [
    'dashboard.view',
    'products.view',
    'warehouses.view',
    'stock.view', 'stock.write',
    'suppliers.view',
    'purchases.view', 'purchases.receive',
    'reports.view',
  ],
  viewer: [
    'dashboard.view',
    'products.view',
    'warehouses.view',
    'stock.view',
    'suppliers.view',
    'purchases.view',
    'reports.view',
  ],
};

export const ROLES = Object.keys(ROLE_PERMISSIONS);

export function permissionsFor(role) {
  const list = ROLE_PERMISSIONS[role] || [];
  return list.includes('*') ? ['*'] : list;
}

export function can(user, permission) {
  if (!user) return false;
  const list = permissionsFor(user.role);
  return list.includes('*') || list.includes(permission);
}

/** Express middleware factory: requires an authenticated user with `permission`. */
export function requirePerm(permission) {
  return (req, res, next) => {
    if (!req.user) return next(Object.assign(new Error('ავტორიზაცია საჭიროა'), { status: 401 }));
    if (!can(req.user, permission)) return next(forbidden());
    next();
  };
}
