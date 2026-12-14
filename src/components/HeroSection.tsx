import { useState } from 'react';
import { Phone, ArrowDownRight, X } from 'lucide-react';
import { sanitizePhoneForTel } from '../data/menuData';
import type { DailyQuotaRecord, ShopSettings } from '../types/shop';
import { MenuImage } from './MenuImage';

interface HeroSectionProps {
  shopSettings: ShopSettings;
  quotasList: DailyQuotaRecord[];
}

export function HeroSection({ shopSettings, quotasList }: HeroSectionProps) {
  const [bannerOpen, setBannerOpen] = useState(true);

  const scheduleSummary =
    quotasList.length > 0
      ? quotasList.length === 1
        ? quotasList[0].shortLabel
        : `${quotasList[0].shortLabel} – ${quotasList[quotasList.length - 1].shortLabel}`
      : 'ยังไม่มีรอบเปิดขาย';

  const telHref = `tel:${sanitizePhoneForTel(shopSettings.phoneDisplay)}`;

  return (
    <div id="top">
      {bannerOpen && (
        <div className="bg-zinc-900 text-zinc-100 h-10 px-4 flex items-center justify-center relative">
          <p className="text-xs sm:text-sm text-center truncate pr-8">
            รอบส่ง {scheduleSummary} · {shopSettings.deliveryTimeWindow} · {shopSettings.cutoffText}
          </p>
          <button
            type="button"
            onClick={() => setBannerOpen(false)}
            aria-label="ปิดแถบแจ้งเตือน"
            className="absolute right-3 p-1 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-8 pb-10 lg:pt-12 lg:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-1 lg:py-3">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-zinc-600">
                <span>{shopSettings.addressText}</span>
                <span aria-hidden="true">·</span>
                <span>{shopSettings.dailyTargetLabel}</span>
              </div>

              <h1
                className="font-display font-bold text-zinc-900 tracking-tight leading-[1.15]"
                style={{
                  fontSize: 'clamp(2.1rem, 3.6vw, 3.25rem)',
                  textWrap: 'balance',
                }}
              >
                {shopSettings.shopName}
              </h1>

              <p className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-[54ch]">
                {shopSettings.heroSubtitle}
              </p>
            </div>

            <div className="pt-8 flex flex-wrap items-center gap-4">
              <a
                href="#menu"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm sm:text-base font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 transition-colors whitespace-nowrap min-h-[44px]"
              >
                <span>เลือกเมนูสั่งจอง</span>
                <ArrowDownRight className="w-4 h-4 shrink-0" />
              </a>

              <a
                href={telHref}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm sm:text-base font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap min-h-[44px]"
              >
                <Phone className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="tabular-nums">
                  {shopSettings.phoneDisplay} ({shopSettings.ownersName})
                </span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="aspect-[4/3] lg:h-full w-full rounded-2xl overflow-hidden bg-zinc-100 border border-zinc-200/80">
              <MenuImage
                src={shopSettings.heroImageUrl}
                alt={shopSettings.shopName}
              />
            </div>
          </div>
        </div>

        <div className="mt-8 lg:mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-zinc-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-zinc-200">
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">รอบวันจัดส่ง</p>
            <p className="text-sm sm:text-base font-semibold text-zinc-900 tabular-nums">
              {scheduleSummary}
            </p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">รอบเวลาจัดส่ง</p>
            <p className="text-sm sm:text-base font-semibold text-zinc-900 tabular-nums">
              {shopSettings.deliveryTimeWindow}
            </p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">โปรโมชั่นค่าส่ง</p>
            <p className="text-sm sm:text-base font-semibold text-amber-800 tabular-nums">
              ยอด {shopSettings.freeDeliveryThreshold} บาทขึ้นไป ส่งฟรี
            </p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-zinc-500">การปิดรับออเดอร์</p>
            <p className="text-sm sm:text-base font-semibold text-zinc-900">
              {shopSettings.cutoffText}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
