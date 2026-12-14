import { Minus, Plus, Check } from 'lucide-react';
import type { CartMap, MenuItem, ShopSettings } from '../types/shop';
import { MenuImage } from './MenuImage';

interface MenuSectionProps {
  menuItems: MenuItem[];
  shopSettings: ShopSettings;
  cart: CartMap;
  onUpdateItem: (id: string, delta: number) => void;
  onAddRecommendedCombo: () => void;
}

export function MenuSection({
  menuItems,
  shopSettings,
  cart,
  onUpdateItem,
  onAddRecommendedCombo,
}: MenuSectionProps) {
  const visibleItems = menuItems.filter((item) => item.isAvailable);

  return (
    <section
      id="menu"
      className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 lg:py-14 border-t border-zinc-200/80"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-800">
            เมนูและราคา · {shopSettings.dailyTargetLabel}
          </p>
          <h2
            className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            เลือกเมนูอาหารและท็อปปิ้ง
          </h2>
        </div>

        {visibleItems.length >= 2 && (
          <button
            type="button"
            onClick={onAddRecommendedCombo}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap self-start md:self-auto cursor-pointer min-h-[44px]"
          >
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="tabular-nums">
              จัดชุดยอดฮิตให้ครบเกณฑ์ส่งฟรี ({shopSettings.freeDeliveryThreshold}+ ฿)
            </span>
          </button>
        )}
      </div>

      {visibleItems.length === 0 ? (
        <div className="p-10 bg-white border border-zinc-200 rounded-xl text-center text-sm text-zinc-500">
          ขณะนี้ยังไม่มีรายการอาหารเปิดจำหน่ายครับ
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {visibleItems.map((item) => {
            const qty = cart[item.id] ?? 0;
            return (
              <article
                key={item.id}
                className="group bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full bg-zinc-100 overflow-hidden">
                  <MenuImage src={item.imageUrl} alt={item.name} />
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-zinc-500">
                      {item.categoryLabel}
                    </p>
                    <h3 className="font-display text-lg font-semibold text-zinc-900 leading-snug">
                      {item.name}
                    </h3>
                    {item.subtitle && (
                      <p className="text-xs font-medium text-amber-800">
                        {item.subtitle}
                      </p>
                    )}
                    <p className="text-sm text-zinc-600 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xl font-bold text-zinc-900 tabular-nums">
                        {item.price}
                      </span>
                      <span className="text-sm text-zinc-600 ml-1">
                        บาท / ชุด
                      </span>
                    </div>

                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => onUpdateItem(item.id, 1)}
                        className="px-4 py-2 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                      >
                        เพิ่มลงตะกร้า
                      </button>
                    ) : (
                      <div className="inline-flex items-center border border-zinc-300 rounded-lg bg-neutral-50">
                        <button
                          type="button"
                          onClick={() => onUpdateItem(item.id, -1)}
                          aria-label={`ลดจำนวน ${item.name}`}
                          className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200/60 rounded-l-lg transition-colors cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-9 text-center text-sm font-semibold text-zinc-900 tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateItem(item.id, 1)}
                          aria-label={`เพิ่มจำนวน ${item.name}`}
                          className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200/60 rounded-r-lg transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
