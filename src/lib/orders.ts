export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PREPARING"
  | "READY_FOR_PICKUP"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "CANCELLED";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Aguardando confirmação",
  CONFIRMED: "Confirmado",
  PREPARING: "Em preparo",
  READY_FOR_PICKUP: "Pronto para retirada",
  IN_TRANSIT: "Em entrega",
  DELIVERED: "Entregue",
  CANCELLED: "Cancelado",
};

export const ORDER_STATUS_COLOR: Record<OrderStatus, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  CONFIRMED: "bg-blue-100 text-blue-800",
  PREPARING: "bg-indigo-100 text-indigo-800",
  READY_FOR_PICKUP: "bg-purple-100 text-purple-800",
  IN_TRANSIT: "bg-cyan-100 text-cyan-800",
  DELIVERED: "bg-green-100 text-green-800",
  CANCELLED: "bg-red-100 text-red-800",
};

/** Transições permitidas para o fornecedor. */
export const PROVIDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY_FOR_PICKUP", "CANCELLED"],
  READY_FOR_PICKUP: ["IN_TRANSIT", "DELIVERED"],
  IN_TRANSIT: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

/** O cliente só pode cancelar enquanto o fornecedor ainda não começou o preparo. */
export const CLIENT_CANCELLABLE: OrderStatus[] = ["PENDING", "CONFIRMED"];

export const PAYMENT_METHOD_LABEL = {
  CASH_ON_DELIVERY: "Dinheiro na entrega/retirada",
  PIX: "PIX (combinar com o fornecedor)",
  DEBIT_CARD: "Cartão de débito na entrega/retirada",
  CREDIT_CARD: "Cartão de crédito na entrega/retirada",
  ONLINE: "Pagar agora online (cartão/PIX)",
} as const;

export const brl = (n: number | string) =>
  Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
