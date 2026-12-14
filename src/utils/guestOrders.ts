import type { OrderRecord } from '../types/shop';

const GUEST_UID_STORAGE_KEY = 'kanomjeen_guest_uid_v1';
const GUEST_ORDERS_STORAGE_KEY = 'kanomjeen_guest_orders_v1';
const MAX_LOCAL_GUEST_ORDERS = 20;

function generateHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getOrCreateGuestOwnerId(): string {
  try {
    const existing = localStorage.getItem(GUEST_UID_STORAGE_KEY);
    if (existing && /^guest_[a-f0-9]{12,32}$/.test(existing)) {
      return existing;
    }
    const created = `guest_${generateHex(8)}`;
    localStorage.setItem(GUEST_UID_STORAGE_KEY, created);
    return created;
  } catch {
    return `guest_${generateHex(8)}`;
  }
}

export function loadGuestOrders(): OrderRecord[] {
  try {
    const raw = localStorage.getItem(GUEST_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as OrderRecord[];
  } catch {
    return [];
  }
}

export function saveGuestOrder(order: OrderRecord): void {
  try {
    const serializable: OrderRecord = {
      ...order,
      createdAt:
        order.createdAt &&
        typeof order.createdAt === 'object' &&
        'seconds' in (order.createdAt as Record<string, unknown>)
          ? order.createdAt
          : { seconds: Math.floor(Date.now() / 1000) },
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
    const existing = loadGuestOrders().filter((o) => o.id !== order.id);
    const next = [serializable, ...existing].slice(0, MAX_LOCAL_GUEST_ORDERS);
    localStorage.setItem(GUEST_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function updateGuestOrderSlip(
  orderId: string,
  paymentSlipUrl: string,
  transferTimeNote: string,
): void {
  try {
    const existing = loadGuestOrders();
    const updated = existing.map((o) =>
      o.id === orderId
        ? {
            ...o,
            paymentMethod: 'promptpay_qr' as const,
            paymentStatus: 'pending_verify' as const,
            paymentSlipUrl,
            transferTimeNote,
            updatedAt: { seconds: Math.floor(Date.now() / 1000) },
          }
        : o,
    );
    localStorage.setItem(GUEST_ORDERS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
}
