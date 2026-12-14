export type DeliveryDateKey = string;

export type DeliveryMethod =
  | 'delivery_free'
  | 'delivery_15'
  | 'pickup_10'
  | 'delivery_standard'
  | 'pickup';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'delivered'
  | 'cancelled';

export type OrderPaymentMethod = 'cash_on_delivery' | 'promptpay_qr';
export type OrderPaymentStatus = 'unpaid' | 'pending_verify' | 'paid' | 'rejected';

export interface ShopSettings {
  shopName: string;
  ownersName: string;
  phoneDisplay: string;
  addressText: string;
  deliveryTimeWindow: string;
  cutoffText: string;
  heroSubtitle: string;
  heroImageUrl: string;
  freeDeliveryThreshold: number;
  deliveryFeeStandard: number;
  deliveryFeePickup: number;
  dailyTargetLabel: string;
  promptPayQrUrl?: string;
  promptPayAccountName?: string;
  promptPayBankName?: string;
  promptPayNumber?: string;
  bankAccountNumber?: string;
  promptPayBasePayload?: string;
  updatedAt?: unknown;
}

export interface MenuItem {
  id: string;
  categoryLabel: string;
  name: string;
  subtitle: string;
  description: string;
  price: number;
  imageUrl: string;
  countsTowardQuota: boolean;
  isAvailable: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export type CartMap = Record<string, number>;

export interface OrderLineItem {
  itemId: string;
  name: string;
  price: number;
  quantity: number;
  lineTotal: number;
}

export interface DailyQuotaRecord {
  dateKey: DeliveryDateKey;
  shortLabel: string;
  fullLabel: string;
  cutoffLabel: string;
  timeWindow: string;
  reservedSets: number;
  maxSets: number;
  isOpen: boolean;
  lastOrderId: string;
  updatedAt?: unknown;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  ownerUid: string;
  customerName: string;
  phone: string;
  deliveryDate: DeliveryDateKey;
  deliveryTimeLabel?: string;
  deliveryMethod: DeliveryMethod;
  locationNote: string;
  items?: OrderLineItem[];
  quotaUnits?: number;
  // Legacy fields from initial schema
  normalSets?: number;
  chickenFeetSets?: number;
  offalSets?: number;
  totalItems: number;
  subtotal: number;
  deliveryFee: number;
  grandTotal: number;
  status: OrderStatus;
  paymentMethod?: OrderPaymentMethod;
  paymentStatus?: OrderPaymentStatus;
  paymentSlipUrl?: string;
  transferTimeNote?: string;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PricingSummary {
  totalItems: number;
  quotaUnits: number;
  subtotal: number;
  isFreeDelivery: boolean;
  amountToFreeDelivery: number;
  deliveryMethod: DeliveryMethod;
  deliveryFee: number;
  grandTotal: number;
  lineItems: OrderLineItem[];
}

export type AccountingType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'transfer' | 'other';

export interface AccountingEntry {
  id: string;
  entryDate: string;
  type: AccountingType;
  category: string;
  title: string;
  amount: number;
  paymentMethod: PaymentMethod;
  sourceOrderId: string;
  note: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UnifiedLedgerRow {
  rowKey: string;
  entryDate: string;
  type: AccountingType;
  category: string;
  title: string;
  amount: number;
  paymentMethod: PaymentMethod | 'order_auto';
  source: 'manual' | 'order_auto';
  sourceOrder?: OrderRecord;
  manualEntry?: AccountingEntry;
  note: string;
  runningBalance: number;
}

export interface AccountingCategoryStat {
  category: string;
  amount: number;
  count: number;
  pct: number;
}

export interface AccountingDailyPoint {
  dateKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface AccountingPrintPayload {
  periodLabel: string;
  orderScopeLabel: string;
  totalIncome: number;
  orderIncome: number;
  manualIncome: number;
  totalExpense: number;
  netProfit: number;
  profitMarginPct: number;
  countedOrderCount: number;
  expenseCount: number;
  incomeCategories: AccountingCategoryStat[];
  expenseCategories: AccountingCategoryStat[];
  dailySeries: AccountingDailyPoint[];
  ledgerRows: UnifiedLedgerRow[];
}


