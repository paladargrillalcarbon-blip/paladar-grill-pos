/**
 * Sistema de Permisos y Roles
 * Define qué puede hacer y ver cada rol en el sistema
 */

export const ROLES = {
  superadmin: {
    label: 'Super Administrador',
    color: '#f59e0b',
    icon: '👑',
    description: 'Acceso total al sistema. Puede gestionar usuarios y configuración avanzada.',
  },
  admin: {
    label: 'Administrador',
    color: '#a855f7',
    icon: '🛡️',
    description: 'Acceso completo excepto gestión de usuarios y configuración del sistema.',
  },
  gerente: {
    label: 'Gerente',
    color: '#8b5cf6',
    icon: '💼',
    description: 'Gestión operativa del restaurante, pedidos activos, caja, facturación y reportes.',
  },
  cajero: {
    label: 'Cajero',
    color: '#3b82f6',
    icon: '💳',
    description: 'Puede operar la caja, cobrar pedidos y ver órdenes activas.',
  },
  mesero: {
    label: 'Mesero',
    color: '#22c55e',
    icon: '🍽️',
    description: 'Puede tomar pedidos, enviarlos a cocina y ver las órdenes activas.',
  },
  cocinero: {
    label: 'Cocinero',
    color: '#f97316',
    icon: '👨‍🍳',
    description: 'Acceso a la vista de cocina (KDS) para gestionar la preparación de pedidos.',
  },
};

// Rutas permitidas por rol
export const ROLE_ROUTES = {
  superadmin: 'all', // todas las rutas
  admin:      ['/', '/pos', '/orders', '/inventory', '/menu', '/recipes', '/promotions', '/staff', '/finance', '/suppliers', '/purchases', '/loyalty'],
  gerente:    ['/', '/pos', '/orders', '/inventory', '/menu', '/recipes', '/promotions', '/staff', '/finance', '/suppliers', '/purchases', '/loyalty'],
  cajero:     ['/', '/pos', '/orders', '/loyalty'],
  mesero:     ['/pos', '/orders'],
  cocinero:   ['/orders'],
};

// Permisos granulares (acciones específicas)
export const PERMISSIONS = {
  // Fidelización
  manageLoyalty:      ['superadmin', 'admin', 'gerente', 'cajero'],

  // Caja
  openCloseRegister:  ['superadmin', 'admin', 'gerente', 'cajero'],
  processPayment:     ['superadmin', 'admin', 'gerente', 'cajero'],
  applyDiscount:      ['superadmin', 'admin', 'gerente', 'cajero'],

  // Pedidos
  createOrder:        ['superadmin', 'admin', 'gerente', 'cajero', 'mesero'],
  cancelOrder:        ['superadmin', 'admin', 'gerente', 'cajero'],

  // Menú & Inventario
  editMenu:           ['superadmin', 'admin', 'gerente'],
  editInventory:      ['superadmin', 'admin', 'gerente'],
  editRecipes:        ['superadmin', 'admin', 'gerente'],
  editPromotions:     ['superadmin', 'admin', 'gerente'],

  // Finanzas
  viewFinance:        ['superadmin', 'admin', 'gerente'],
  exportReports:      ['superadmin', 'admin', 'gerente'],

  // Personal
  viewStaff:          ['superadmin', 'admin', 'gerente'],
  editStaff:          ['superadmin', 'admin', 'gerente'],

  // Proveedores
  viewSuppliers:      ['superadmin', 'admin', 'gerente'],
  editSuppliers:      ['superadmin', 'admin', 'gerente'],

  // Sistema
  manageUsers:        ['superadmin'],
  accessSettings:     ['superadmin'],
};

/**
 * Ruta inicial recomendada según el rol
 */
export const getDefaultRouteForRole = (role) => {
  const allowed = ROLE_ROUTES[role];
  if (allowed === 'all') return '/';
  if (Array.isArray(allowed) && allowed.length > 0) return allowed[0];
  return '/pos';
};

/**
 * Verifica si un rol tiene un permiso específico
 */
export const hasPermission = (role, permission) => {
  if (!role || !PERMISSIONS[permission]) return false;
  return PERMISSIONS[permission].includes(role);
};

/**
 * Verifica si un rol puede acceder a una ruta
 */
export const canAccessRoute = (role, route) => {
  if (!role) return false;
  const allowed = ROLE_ROUTES[role];
  if (allowed === 'all') return true;
  if (!allowed) return false;
  // exact match or starts with (for nested routes)
  return allowed.some(r => route === r || route.startsWith(r + '/'));
};
