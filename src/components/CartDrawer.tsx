import { X, Minus, Plus, ShoppingBag, ArrowRight } from 'lucide-react';
import type {
  CartMap,
  MenuItem,
  PricingSummary,
  ShopSettings,
} from '../types/shop';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  menuItems: MenuItem[];
  shopSettings: ShopSettings;
  cart: CartMap;
  pricing: PricingSummary;
  onUpdateItem: (id: string, delta: number) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  onClose,
  menuItems,
  shopSettings,
  cart,
  pricing,
  onUpdateItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="ตะกร้าสั่งจอง"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200">
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-amber-700" />
            <h2 className="font-display text-lg font-bold text-zinc-900">
              ตะกร้าสั่งจอง ({pricing.totalItems})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดตะกร้า"
            className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {pricing.totalItems === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-base font-medium text-zinc-700">
                ยังไม่มีรายการในตะกร้า
              </p>
              <p className="text-sm text-zinc-500">
                เลือกเมนูอาหารหรือท็อปปิ้งเพิ่มเติมจากหน้าร้านได้เลยครับ
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {menuItems.map((item) => {
                const qty = cart[item.id] ?? 0;
                if (qty === 0 || !item.isAvailable) return null;
                return (
                  <div
                    key={item.id}
                    className="py-4 first:pt-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-zinc-900 truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-zinc-500 tabular-nums">
                        {item.price} บาท / ชุด
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="inline-flex items-center border border-zinc-300 rounded-lg bg-neutral-50">
                        <button
                          type="button"
                          onClick={() => onUpdateItem(item.id, -1)}
                          aria-label={`ลด ${item.name}`}
                          className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-200/60 rounded-l-lg cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateItem(item.id, 1)}
                          aria-label={`เพิ่ม ${item.name}`}
                          className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-200/60 rounded-r-lg cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="w-14 text-right text-sm font-bold text-zinc-900 tabular-nums">
                        {qty * item.price} ฿
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {pricing.totalItems > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-neutral-50 space-y-4">
            <div className="text-xs font-medium">
              {pricing.isFreeDelivery ? (
                <span className="text-emerald-700">
                  ยอดครบ {shopSettings.freeDeliveryThreshold} บาทแล้ว — ได้รับสิทธิ์ส่งฟรี
                </span>
              ) : (
                <span className="text-amber-800 tabular-nums">
                  สั่งเพิ่มอีก {pricing.amountToFreeDelivery} บาท เพื่อรับสิทธิ์ส่งฟรี ({shopSettings.freeDeliveryThreshold}+ ฿)
                </span>
              )}
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>ยอดรวมค่าอาหาร</span>
                <span className="tabular-nums font-medium text-zinc-900">
                  {pricing.subtotal} บาท
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>ค่าจัดส่ง ({shopSettings.addressText})</span>
                <span className="tabular-nums font-medium text-zinc-900">
                  {pricing.deliveryFee === 0
                    ? 'ฟรี (0 บาท)'
                    : `${pricing.deliveryFee} บาท`}
                </span>
              </div>
              <div className="pt-2 border-t border-zinc-200 flex justify-between text-base font-bold text-zinc-900">
                <span>ยอดรวมทั้งหมด</span>
                <span className="tabular-nums text-amber-800">
                  {pricing.grandTotal} บาท
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 transition-colors cursor-pointer min-h-[44px]"
            >
              <span>กรอกจุดส่งและยืนยันออเดอร์</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
