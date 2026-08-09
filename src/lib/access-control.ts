import type { MiseData, Role } from "./types";

export type Permission =
  | "view_dashboard"
  | "manage_counter_orders"
  | "manage_table_orders"
  | "manage_delivery_orders"
  | "manage_kitchen"
  | "manage_catalog"
  | "manage_tables"
  | "manage_stock"
  | "view_reports"
  | "manage_cash"
  | "manage_unit"
  | "manage_users";

export type OperationalView =
  | "overview"
  | "service"
  | "tables"
  | "delivery"
  | "kitchen"
  | "catalog"
  | "stock"
  | "reports"
  | "admin"
  | "integrations";

export const roleLabel: Record<Role, string> = {
  owner: "Dono/Admin",
  manager: "Gerente",
  cashier: "Caixa",
  kitchen: "Cozinha",
  stock: "Estoque",
};

const allPermissions: Permission[] = [
  "view_dashboard",
  "manage_counter_orders",
  "manage_table_orders",
  "manage_delivery_orders",
  "manage_kitchen",
  "manage_catalog",
  "manage_tables",
  "manage_stock",
  "view_reports",
  "manage_cash",
  "manage_unit",
  "manage_users",
];

export const rolePermissions: Record<Role, readonly Permission[]> = {
  owner: allPermissions,
  manager: allPermissions,
  cashier: ["view_dashboard", "manage_counter_orders", "manage_table_orders", "manage_cash"],
  kitchen: ["manage_kitchen"],
  stock: ["manage_catalog", "manage_stock"],
};

const viewPermission: Partial<Record<OperationalView, Permission>> = {
  overview: "view_dashboard",
  service: "manage_counter_orders",
  tables: "manage_table_orders",
  delivery: "manage_delivery_orders",
  kitchen: "manage_kitchen",
  catalog: "manage_catalog",
  stock: "manage_stock",
  reports: "view_reports",
};

const mutationPermissions: Record<string, readonly Permission[]> = {
  create_order: ["manage_counter_orders", "manage_table_orders", "manage_delivery_orders"],
  append_order_items: ["manage_counter_orders", "manage_table_orders", "manage_delivery_orders"],
  update_order_status: ["manage_counter_orders", "manage_table_orders", "manage_delivery_orders"],
  advance_production_ticket: ["manage_kitchen"],
  pay_order: ["manage_cash"],
  update_whatsapp_status: ["manage_delivery_orders"],
  update_delivery_item_availability: ["manage_delivery_orders"],
  open_cash: ["manage_cash"],
  close_cash: ["manage_cash"],
  create_product: ["manage_catalog"],
  create_recipe_item: ["manage_catalog", "manage_stock"],
  create_table: ["manage_tables"],
  stock_adjustment: ["manage_stock"],
  update_unit_settings: ["manage_unit"],
  create_ingredient: ["manage_catalog", "manage_stock"],
  create_user_profile: ["manage_users"],
};

export function hasPermission(role: Role, permission: Permission) {
  return rolePermissions[role].includes(permission);
}

export function canAccessView(role: Role, view: OperationalView) {
  if (view === "admin") {
    return hasPermission(role, "manage_unit") || hasPermission(role, "manage_users");
  }

  if (view === "integrations") return false;

  const permission = viewPermission[view];

  return permission ? hasPermission(role, permission) : false;
}

export function canPerformMutation(role: Role, mutationType: string) {
  const permissions = mutationPermissions[mutationType];

  return permissions?.some((permission) => hasPermission(role, permission)) ?? false;
}

export function canAssignRole(actorRole: Role, targetRole: Role) {
  if (actorRole === "owner") return true;

  return (
    actorRole === "manager" &&
    (targetRole === "cashier" || targetRole === "kitchen" || targetRole === "stock")
  );
}

export function assignableRoles(actorRole: Role) {
  return (Object.keys(roleLabel) as Role[]).filter((role) => canAssignRole(actorRole, role));
}

export function scopeDataForRole(data: MiseData, role: Role): MiseData {
  if (role === "owner" || role === "manager") return data;

  const hiddenCashSession = {
    ...data.cashSession,
    openedBy: "",
    openingAmount: 0,
    expectedAmount: 0,
    status: "closed" as const,
  };

  const hidden = {
    users: [],
    whatsappTemplates: [],
  };

  if (role === "cashier") {
    const inPersonOrders = data.orders.filter(
      (order) => order.channel === "counter" || order.channel === "table",
    );
    const deliveryCashSummaries = data.orders
      .filter((order) => order.channel === "delivery")
      .map((order) => ({
        ...order,
        customerId: undefined,
        items: [],
        deliveryFee: 0,
        discount: 0,
        payments: order.payments.filter((payment) => payment.method === "cash"),
      }))
      .filter((order) => order.payments.length > 0);
    const orders = [...inPersonOrders, ...deliveryCashSummaries];
    const customerIds = new Set(
      orders.map((order) => order.customerId).filter((id): id is string => Boolean(id)),
    );

    return {
      ...data,
      ...hidden,
      orders,
      productionTickets: [],
      customers: data.customers.filter((customer) => customerIds.has(customer.id)),
      ingredients: [],
      lots: [],
      recipe: [],
      movements: [],
      deliveryDetails: [],
      deliveryAvailability: [],
    };
  }

  if (role === "kitchen") {
    const kitchenStatuses = new Set(["new", "preparing", "ready"]);
    const kitchenOrders = data.orders
      .filter((order) => kitchenStatuses.has(order.status))
      .map((order) => ({
        ...order,
        customerId: undefined,
        deliveryFee: 0,
        discount: 0,
        payments: [],
      }));
    const kitchenOrderIds = new Set(kitchenOrders.map((order) => order.id));

    return {
      ...data,
      ...hidden,
      orders: kitchenOrders,
      productionTickets: data.productionTickets.filter((ticket) =>
        kitchenOrderIds.has(ticket.orderId),
      ),
      customers: [],
      ingredients: [],
      lots: [],
      recipe: [],
      movements: [],
      deliveryDetails: [],
      deliveryAvailability: [],
      cashSession: hiddenCashSession,
    };
  }

  return {
    ...data,
    ...hidden,
    customers: [],
    orders: [],
    productionTickets: [],
    deliveryDetails: [],
    deliveryAvailability: [],
    cashSession: hiddenCashSession,
  };
}
