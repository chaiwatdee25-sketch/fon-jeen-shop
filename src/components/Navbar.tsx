import { ShoppingBag } from 'lucide-react';

interface NavbarProps {
  shopName: string;
  totalItems: number;
  onOpenCart: () => void;
  onOpenOrders: () => void;
}

export function Navbar({
  shopName,
  totalItems,
  onOpenCart,
  onOpenOrders,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 bg-neutral-50/95 backdrop-blur-sm border-b border-zinc-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 max-w-[220px] truncate focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-700 rounded"
        >
          {shopName}
        </a>

        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
        >
          <a
            href="#menu"
            className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            เมนูวันนี้
          </a>
          <a
            href="#schedule"
            className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            รอบจัดส่ง
          </a>
          <a
            href="#delivery"
            className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            ค่าส่งและนัดรับ
          </a>
          <button
            type="button"
            onClick={onOpenOrders}
            className="hover:text-zinc-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            ตรวจเช็กออเดอร์ / จัดการร้าน
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenOrders}
            className="md:hidden px-3 py-2 text-xs font-medium text-zinc-700 hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            ออเดอร์/ร้าน
          </button>
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">
              {totalItems > 0 ? `ตะกร้าสั่งจอง (${totalItems})` : 'สั่งจองล่วงหน้า'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
