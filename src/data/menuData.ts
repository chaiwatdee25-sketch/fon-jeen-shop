import type {
  CartMap,
  DailyQuotaRecord,
  MenuItem,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  PricingSummary,
  ShopSettings,
} from '../types/shop';

export const ADMIN_EMAIL = 'chaiwatdee25@gmail.com';
export const DEFAULT_MAX_DAILY_SETS = 60;

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: 'ขนมจีนพี่นิดเดียว',
  ownersName: 'พี่นิดเดียว / น้องสายฝน',
  phoneDisplay: '081-879-5745',
  addressText: 'เขตตัวเมืองสุรินทร์ จ.สุรินทร์',
  deliveryTimeWindow: 'รอบเที่ยง 11.00 – 13.00 น.',
  cutoffText: 'ปิดรับออเดอร์ล่วงหน้า 1 วัน เวลา 18.00 น.',
  heroSubtitle:
    'น้ำยากะทิสดโขลกเครื่องแกงหอมมัน เนื้อปลาทูแท้ ตุ๋นขาไก่เปื่อยนุ่มละลายในปาก เสิร์ฟพร้อมผักสดครบชุด ส่งตรงรอบเที่ยงในเขตตัวเมืองสุรินทร์',
  heroImageUrl: '/src/assets/images/hero_kanom_jeen_1797220180077.jpg',
  freeDeliveryThreshold: 90,
  deliveryFeeStandard: 15,
  deliveryFeePickup: 10,
  dailyTargetLabel: 'ทำสดใหม่วันละ 30–60 ชุด',
  promptPayQrUrl: '/assets/aistudio/305589_c902d89f.jpg',
  promptPayAccountName: 'นาย อัครพล ห่อทรัพย์',
  promptPayBankName: 'ธนาคารกรุงเทพ (Bangkok Bank)',
  promptPayNumber: '088-xxx-6988',
  bankAccountNumber: '',
  promptPayBasePayload:
    '00020101021229370016A0000006770101110113006688078698853037645802TH6304D7F8',
};

export const DEFAULT_MENU_ITEMS: MenuItem[] = [
  {
    id: 'normalSets',
    categoryLabel: 'เมนูหลัก · ชุดปกติ',
    name: 'ขนมจีนน้ำยากะทิปลาทูขาไก่',
    subtitle: 'ชุดปกติ + ผักสดครบชุด',
    description:
      'น้ำยากะทิสดโขลกเครื่องแกงหอมมัน เนื้อปลาทูแท้เข้มข้นพร้อมขาไก่ตุ๋น เส้นขนมจีนสด และผักเคียงครบชุด',
    price: 40,
    imageUrl: '/src/assets/images/menu_kanom_jeen_set_1797220182276.jpg',
    countsTowardQuota: true,
    isAvailable: true,
    sortOrder: 1,
  },
  {
    id: 'chickenFeetSets',
    categoryLabel: 'ท็อปปิ้งแยกชุด',
    name: 'ชุดขาไก่ตุ๋นเปื่อย (3 ชิ้น)',
    subtitle: 'สั่งเพิ่มความฟิน',
    description:
      'ขาไก่คัดไซส์ตุ๋นในน้ำยากะทิสมุนไพรจนเปื่อยนุ่มละมุนลิ้น ร่อนจากกระดูก แยกถุง 3 ชิ้นเต็มคำ',
    price: 20,
    imageUrl: '/src/assets/images/menu_braised_chicken_feet_1797220180827.jpg',
    countsTowardQuota: false,
    isAvailable: true,
    sortOrder: 2,
  },
  {
    id: 'offalSets',
    categoryLabel: 'ท็อปปิ้งแยกชุด',
    name: 'ชุดเครื่องในไก่ตุ๋น (ตับ + กึ๋น)',
    subtitle: 'สั่งเพิ่มความฟิน',
    description:
      'ตับไก่เนื้อนวลและกึ๋นไก่กรุบกรอบ ล้างสะอาดไร้กลิ่นคาว ตุ๋นเข้าเนื้อน้ำยากะทิเข้มข้น',
    price: 20,
    imageUrl: '/src/assets/images/menu_braised_chicken_offal_1797220181038.jpg',
    countsTowardQuota: false,
    isAvailable: true,
    sortOrder: 3,
  },
];

export const DEFAULT_SELLING_DATES: DailyQuotaRecord[] = [
  {
    dateKey: '2026-12-19',
    shortLabel: 'เสาร์ 19 ธ.ค.',
    fullLabel: 'วันเสาร์ที่ 19 ธันวาคม 2569',
    cutoffLabel: 'ปิดรับ ศ. 18 ธ.ค. 18.00 น.',
    timeWindow: 'รอบเที่ยง 11.00 – 13.00 น.',
    reservedSets: 0,
    maxSets: DEFAULT_MAX_DAILY_SETS,
    isOpen: true,
    lastOrderId: 'init',
  },
  {
    dateKey: '2026-12-20',
    shortLabel: 'อาทิตย์ 20 ธ.ค.',
    fullLabel: 'วันอาทิตย์ที่ 20 ธันวาคม 2569',
    cutoffLabel: 'ปิดรับ ส. 19 ธ.ค. 18.00 น.',
    timeWindow: 'รอบเที่ยง 11.00 – 13.00 น.',
    reservedSets: 0,
    maxSets: DEFAULT_MAX_DAILY_SETS,
    isOpen: true,
    lastOrderId: 'init',
  },
  {
    dateKey: '2026-12-21',
    shortLabel: 'จันทร์ 21 ธ.ค.',
    fullLabel: 'วันจันทร์ที่ 21 ธันวาคม 2569',
    cutoffLabel: 'ปิดรับ อา. 20 ธ.ค. 18.00 น.',
    timeWindow: 'รอบเที่ยง 11.00 – 13.00 น.',
    reservedSets: 0,
    maxSets: DEFAULT_MAX_DAILY_SETS,
    isOpen: true,
    lastOrderId: 'init',
  },
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; toneClass: string }
> = {
  pending: {
    label: 'รอยืนยันออเดอร์',
    toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  confirmed: {
    label: 'ยืนยันออเดอร์แล้ว',
    toneClass: 'text-sky-800 bg-sky-50 border-sky-200',
  },
  preparing: {
    label: 'กำลังจัดเตรียมความอร่อย',
    toneClass: 'text-indigo-800 bg-indigo-50 border-indigo-200',
  },
  delivered: {
    label: 'จัดส่งเรียบร้อยแล้ว',
    toneClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  },
  cancelled: {
    label: 'ยกเลิกแล้ว',
    toneClass: 'text-zinc-600 bg-zinc-100 border-zinc-200',
  },
};

export const PAYMENT_STATUS_META: Record<
  'unpaid' | 'pending_verify' | 'paid' | 'rejected',
  { label: string; toneClass: string }
> = {
  unpaid: {
    label: 'ยังไม่ชำระ / เก็บปลายทาง',
    toneClass: 'text-zinc-700 bg-zinc-100 border-zinc-200',
  },
  pending_verify: {
    label: 'แนบสลิปแล้ว · รอตรวจสอบ',
    toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  paid: {
    label: 'โอนชำระเรียบร้อยแล้ว',
    toneClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  },
  rejected: {
    label: 'สลิปไม่ถูกต้อง (กรุณาแนบใหม่)',
    toneClass: 'text-rose-800 bg-rose-50 border-rose-200',
  },
};

export function sanitizePhoneForTel(phoneDisplay: string): string {
  const digits = phoneDisplay.replace(/[^0-9+]/g, '');
  return digits || '0818795745';
}

export function formatThaiDateLabels(dateKey: string): {
  shortLabel: string;
  fullLabel: string;
  cutoffLabel: string;
} {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { shortLabel: dateKey, fullLabel: dateKey, cutoffLabel: '' };
  }
  const [y, m, d] = parts;
  const dateObj = new Date(y, m - 1, d);
  const thaiDaysShort = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  const thaiDaysLong = [
    'อาทิตย์',
    'จันทร์',
    'อังคาร',
    'พุธ',
    'พฤหัสบดี',
    'ศุกร์',
    'เสาร์',
  ];
  const thaiMonthsShort = [
    'ม.ค.',
    'ก.พ.',
    'มี.ค.',
    'เม.ย.',
    'พ.ค.',
    'มิ.ย.',
    'ก.ค.',
    'ส.ค.',
    'ก.ย.',
    'ต.ค.',
    'พ.ย.',
    'ธ.ค.',
  ];
  const thaiMonthsLong = [
    'มกราคม',
    'กุมภาพันธ์',
    'มีนาคม',
    'เมษายน',
    'พฤษภาคม',
    'มิถุนายน',
    'กรกฎาคม',
    'สิงหาคม',
    'กันยายน',
    'ตุลาคม',
    'พฤศจิกายน',
    'ธันวาคม',
  ];

  const dayIdx = dateObj.getDay();
  const prevDay = new Date(y, m - 1, d - 1);
  const beYear = y + 543;

  return {
    shortLabel: `${thaiDaysLong[dayIdx]} ${d} ${thaiMonthsShort[m - 1]}`,
    fullLabel: `วัน${thaiDaysLong[dayIdx]}ที่ ${d} ${thaiMonthsLong[m - 1]} ${beYear}`,
    cutoffLabel: `ปิดรับ ${thaiDaysShort[prevDay.getDay()]} ${prevDay.getDate()} ${thaiMonthsShort[prevDay.getMonth()]} 18.00 น.`,
  };
}

export function calculatePricing(
  menuItems: MenuItem[],
  cart: CartMap,
  settings: ShopSettings,
  underThresholdMethod: 'delivery_standard' | 'pickup',
): PricingSummary {
  const lineItems: OrderLineItem[] = [];
  let totalItems = 0;
  let quotaUnits = 0;
  let subtotal = 0;

  for (const item of menuItems) {
    const qty = cart[item.id] ?? 0;
    if (qty > 0 && item.isAvailable) {
      const lineTotal = qty * item.price;
      lineItems.push({
        itemId: item.id,
        name: item.name,
        price: item.price,
        quantity: qty,
        lineTotal,
      });
      totalItems += qty;
      if (item.countsTowardQuota) {
        quotaUnits += qty;
      }
      subtotal += lineTotal;
    }
  }

  if (totalItems === 0) {
    return {
      totalItems: 0,
      quotaUnits: 0,
      subtotal: 0,
      isFreeDelivery: false,
      amountToFreeDelivery: settings.freeDeliveryThreshold,
      deliveryMethod: underThresholdMethod,
      deliveryFee: 0,
      grandTotal: 0,
      lineItems: [],
    };
  }

  const isFreeDelivery = subtotal >= settings.freeDeliveryThreshold;
  const deliveryMethod = isFreeDelivery ? 'delivery_free' : underThresholdMethod;
  const deliveryFee = isFreeDelivery
    ? 0
    : underThresholdMethod === 'pickup'
      ? settings.deliveryFeePickup
      : settings.deliveryFeeStandard;

  return {
    totalItems,
    quotaUnits,
    subtotal,
    isFreeDelivery,
    amountToFreeDelivery: Math.max(0, settings.freeDeliveryThreshold - subtotal),
    deliveryMethod,
    deliveryFee,
    grandTotal: subtotal + deliveryFee,
    lineItems,
  };
}

export function normalizeOrderItems(order: OrderRecord): OrderLineItem[] {
  if (order.items && order.items.length > 0) {
    return order.items;
  }
  const legacy: OrderLineItem[] = [];
  if (order.normalSets && order.normalSets > 0) {
    legacy.push({
      itemId: 'normalSets',
      name: 'ขนมจีนน้ำยากะทิปลาทูขาไก่ (ชุดปกติ)',
      price: 40,
      quantity: order.normalSets,
      lineTotal: order.normalSets * 40,
    });
  }
  if (order.chickenFeetSets && order.chickenFeetSets > 0) {
    legacy.push({
      itemId: 'chickenFeetSets',
      name: 'ชุดขาไก่ตุ๋นเปื่อย (3 ชิ้น)',
      price: 20,
      quantity: order.chickenFeetSets,
      lineTotal: order.chickenFeetSets * 20,
    });
  }
  if (order.offalSets && order.offalSets > 0) {
    legacy.push({
      itemId: 'offalSets',
      name: 'ชุดเครื่องในไก่ตุ๋น (ตับ+กึ๋น)',
      price: 20,
      quantity: order.offalSets,
      lineTotal: order.offalSets * 20,
    });
  }
  return legacy;
}

export function getQuotaDateDisplay(
  dateKey: string,
  quotasList: DailyQuotaRecord[],
): DailyQuotaRecord {
  const found = quotasList.find((q) => q.dateKey === dateKey);
  if (found) return found;
  const labels = formatThaiDateLabels(dateKey);
  return {
    dateKey,
    shortLabel: labels.shortLabel,
    fullLabel: labels.fullLabel,
    cutoffLabel: labels.cutoffLabel,
    timeWindow: DEFAULT_SHOP_SETTINGS.deliveryTimeWindow,
    reservedSets: 0,
    maxSets: DEFAULT_MAX_DAILY_SETS,
    isOpen: true,
    lastOrderId: 'fallback',
  };
}

export function formatChatOrderMessage(params: {
  orderCode?: string;
  shopSettings: ShopSettings;
  customerName: string;
  phone: string;
  dateOption: DailyQuotaRecord;
  locationNote: string;
  note: string;
  paymentMethodLabel?: string;
  pricing: PricingSummary;
}): string {
  const itemLines = params.pricing.lineItems.map(
    (li) => `${li.name} ${li.quantity} ชุด (${li.lineTotal} ฿)`,
  );

  const deliveryLabel =
    params.pricing.deliveryFee === 0
      ? `ส่งฟรี (${params.shopSettings.addressText})`
      : params.pricing.deliveryMethod === 'pickup' ||
          params.pricing.deliveryMethod === 'pickup_10'
        ? `นัดรับจุดใกล้เคียง (+${params.pricing.deliveryFee} ฿)`
        : `ค่าส่ง (${params.shopSettings.addressText}) (+${params.pricing.deliveryFee} ฿)`;

  const headerLine = params.orderCode
    ? `สั่งจอง ${params.shopSettings.shopName} [${params.orderCode}]`
    : `สั่งจอง ${params.shopSettings.shopName}`;

  return [
    headerLine,
    `1. ชื่อ – เบอร์โทร: ${params.customerName.trim() || '-'} (${params.phone.trim() || '-'})`,
    `2. รายการที่สั่ง: ${itemLines.length > 0 ? itemLines.join(' + ') : '-'}`,
    `3. วันที่ต้องการรับ: ${params.dateOption.fullLabel} (${params.dateOption.timeWindow || params.shopSettings.deliveryTimeWindow})`,
    `4. จุดส่ง / โลเคชัน: ${params.locationNote.trim() || '-'}`,
    `ยอดอาหาร ${params.pricing.subtotal} บาท · ${deliveryLabel} · รวมทั้งหมด ${params.pricing.grandTotal} บาท`,
    params.paymentMethodLabel ? `วิธีชำระเงิน: ${params.paymentMethodLabel}` : '',
    params.note.trim() ? `หมายเหตุ: ${params.note.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
