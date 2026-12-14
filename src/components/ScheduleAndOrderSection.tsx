import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  MapPin,
  Phone,
  Truck,
  Clock,
  AlertCircle,
  Loader2,
  Printer,
  QrCode,
  Banknote,
  Upload,
  Download,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_SHOP_SETTINGS,
  PAYMENT_STATUS_META,
  formatChatOrderMessage,
  getQuotaDateDisplay,
  normalizeOrderItems,
  sanitizePhoneForTel,
} from '../data/menuData';
import { compressImageFileToDataUrl } from '../utils/imageCompression';
import { resolveAssetUrl } from '../utils/assetUrl';
import {
  renderPromptPayQrDataUrl,
  resolveDynamicPromptPayPayload,
} from '../utils/promptPayQr';
import type {
  CartMap,
  DailyQuotaRecord,
  DeliveryDateKey,
  MenuItem,
  OrderPaymentMethod,
  OrderRecord,
  PricingSummary,
  ShopSettings,
} from '../types/shop';

interface ScheduleAndOrderSectionProps {
  user: User | null;
  shopSettings: ShopSettings;
  menuItems: MenuItem[];
  quotasList: DailyQuotaRecord[];
  cart: CartMap;
  pricing: PricingSummary;
  selectedDate: DeliveryDateKey;
  onSelectDate: (date: DeliveryDateKey) => void;
  underThresholdMethod: 'delivery_standard' | 'pickup';
  onChangeUnderThresholdMethod: (method: 'delivery_standard' | 'pickup') => void;
  onUpdateItem: (id: string, delta: number) => void;
  onSubmitOrder: (payload: {
    customerName: string;
    phone: string;
    locationNote: string;
    note: string;
    paymentMethod: OrderPaymentMethod;
    paymentSlipUrl: string;
    transferTimeNote: string;
  }) => Promise<OrderRecord>;
  lastSubmittedOrder: OrderRecord | null;
  onClearReceipt: () => void;
  onPrintOrder: (order: OrderRecord) => void;
  onAttachOrderSlip: (
    orderId: string,
    paymentSlipUrl: string,
    transferTimeNote: string,
  ) => Promise<void>;
}

export function ScheduleAndOrderSection({
  user,
  shopSettings,
  menuItems,
  quotasList,
  cart,
  pricing,
  selectedDate,
  onSelectDate,
  underThresholdMethod,
  onChangeUnderThresholdMethod,
  onUpdateItem,
  onSubmitOrder,
  lastSubmittedOrder,
  onClearReceipt,
  onPrintOrder,
  onAttachOrderSlip,
}: ScheduleAndOrderSectionProps) {
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<OrderPaymentMethod>('promptpay_qr');
  const [paymentSlipUrl, setPaymentSlipUrl] = useState('');
  const [transferTimeNote, setTransferTimeNote] = useState('');
  const [slipBusy, setSlipBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedChat, setCopiedChat] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [checkoutQrDataUrl, setCheckoutQrDataUrl] = useState<string | null>(
    null,
  );
  const [receiptQrDataUrl, setReceiptQrDataUrl] = useState<string | null>(null);

  const qrImageSrc = resolveAssetUrl(
    shopSettings.promptPayQrUrl || DEFAULT_SHOP_SETTINGS.promptPayQrUrl!,
  );
  const qrAccountName =
    shopSettings.promptPayAccountName ||
    DEFAULT_SHOP_SETTINGS.promptPayAccountName!;
  const qrBankName =
    shopSettings.promptPayBankName || DEFAULT_SHOP_SETTINGS.promptPayBankName!;
  const qrPhone =
    shopSettings.promptPayNumber || DEFAULT_SHOP_SETTINGS.promptPayNumber!;
  const bankAcc = shopSettings.bankAccountNumber || '';

  useEffect(() => {
    let active = true;
    if (paymentMethod !== 'promptpay_qr') return;
    const targetAmount = pricing.totalItems > 0 ? pricing.grandTotal : undefined;
    const payload = resolveDynamicPromptPayPayload(shopSettings, targetAmount);
    if (!payload) {
      setCheckoutQrDataUrl(null);
      return;
    }
    renderPromptPayQrDataUrl(payload, 360)
      .then((url) => {
        if (active) setCheckoutQrDataUrl(url);
      })
      .catch(() => {
        if (active) setCheckoutQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [shopSettings, pricing.grandTotal, pricing.totalItems, paymentMethod]);

  useEffect(() => {
    let active = true;
    if (
      !lastSubmittedOrder ||
      lastSubmittedOrder.paymentMethod !== 'promptpay_qr'
    ) {
      setReceiptQrDataUrl(null);
      return;
    }
    const payload = resolveDynamicPromptPayPayload(
      shopSettings,
      lastSubmittedOrder.grandTotal,
    );
    if (!payload) {
      setReceiptQrDataUrl(null);
      return;
    }
    renderPromptPayQrDataUrl(payload, 360)
      .then((url) => {
        if (active) setReceiptQrDataUrl(url);
      })
      .catch(() => {
        if (active) setReceiptQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [shopSettings, lastSubmittedOrder]);

  const selectedQuota = quotasList.find((q) => q.dateKey === selectedDate);
  const remainingForSelected = selectedQuota
    ? Math.max(0, selectedQuota.maxSets - selectedQuota.reservedSets)
    : 60;
  const isSelectedDateClosed =
    !selectedQuota ||
    !selectedQuota.isOpen ||
    (pricing.quotaUnits > 0 && remainingForSelected < pricing.quotaUnits);

  const telHref = `tel:${sanitizePhoneForTel(shopSettings.phoneDisplay)}`;

  const validateInputs = (): string | null => {
    if (pricing.totalItems === 0) {
      return 'กรุณาเลือกเมนูอาหารอย่างน้อย 1 ชุดก่อนสั่งซื้อครับ';
    }
    if (!selectedDate || !selectedQuota) {
      return 'กรุณาเลือกวันจัดส่งที่เปิดรับออเดอร์ครับ';
    }
    const trimmedName = customerName.trim();
    if (trimmedName.length < 1 || trimmedName.length > 100) {
      return 'กรุณากรอกชื่อผู้รับ (1–100 ตัวอักษร)';
    }
    const trimmedPhone = phone.trim();
    if (!/^[0-9\-\s+]{9,20}$/.test(trimmedPhone)) {
      return 'กรุณากรอกเบอร์โทรศัพท์ติดต่อให้ถูกต้อง (เช่น 081-879-5745)';
    }
    const trimmedLocation = locationNote.trim();
    if (trimmedLocation.length < 2 || trimmedLocation.length > 300) {
      return `กรุณาระบุจุดส่งหรือปักหมุดสถานที่ใน${shopSettings.addressText}`;
    }
    if (note.trim().length > 300) {
      return 'หมายเหตุเพิ่มเติมต้องไม่เกิน 300 ตัวอักษร';
    }
    if (isSelectedDateClosed) {
      return 'รอบวันที่เลือกเต็มโควตาหรือปิดรับออเดอร์แล้ว กรุณาเลือกวันอื่นครับ';
    }
    return null;
  };

  const handleCopyChat = async () => {
    const dateOption = getQuotaDateDisplay(selectedDate, quotasList);
    const paymentMethodLabel =
      paymentMethod === 'promptpay_qr'
        ? `โอนเงิน PromptPay QR (${qrAccountName} · ${qrBankName})`
        : 'ชำระเงินปลายทาง / เงินสด';

    const text = formatChatOrderMessage({
      shopSettings,
      customerName,
      phone,
      dateOption,
      locationNote,
      note,
      paymentMethodLabel,
      pricing,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedChat(true);
      setTimeout(() => setCopiedChat(false), 2500);
    } catch {
      setFormError(
        `ไม่สามารถคัดลอกอัตโนมัติได้ กรุณากดโทรสั่งที่ ${shopSettings.phoneDisplay}`,
      );
    }
  };

  const handleCopyReceipt = async (order: OrderRecord) => {
    const lineItems = normalizeOrderItems(order);
    const dateOption = getQuotaDateDisplay(order.deliveryDate, quotasList);
    const paymentMethodLabel =
      order.paymentMethod === 'promptpay_qr'
        ? `โอนเงิน PromptPay QR (${qrAccountName})`
        : 'ชำระเงินปลายทาง / เงินสด';
    const text = formatChatOrderMessage({
      orderCode: order.orderCode,
      shopSettings,
      customerName: order.customerName,
      phone: order.phone,
      dateOption,
      locationNote: order.locationNote,
      note: order.note,
      paymentMethodLabel,
      pricing: {
        totalItems: order.totalItems,
        quotaUnits: order.quotaUnits ?? 0,
        subtotal: order.subtotal,
        isFreeDelivery: order.deliveryFee === 0,
        amountToFreeDelivery: 0,
        deliveryMethod: order.deliveryMethod,
        deliveryFee: order.deliveryFee,
        grandTotal: order.grandTotal,
        lineItems,
      },
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleUploadSlip = async (
    e: React.ChangeEvent<HTMLInputElement>,
    attachToOrderId?: string,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSlipBusy(true);
    setFormError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, 780, 0.78);
      if (attachToOrderId) {
        await onAttachOrderSlip(
          attachToOrderId,
          compressed,
          transferTimeNote.trim() || 'แนบสลิปหลังสั่งซื้อแล้ว',
        );
      } else {
        setPaymentSlipUrl(compressed);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดสลิปได้',
      );
    } finally {
      setSlipBusy(false);
    }
  };

  const handleDownloadQrImage = async (
    customQrDataUrl?: string | null,
    amount?: number,
    orderCode?: string,
  ) => {
    const srcToDraw = customQrDataUrl || qrImageSrc;
    if (!customQrDataUrl) {
      const link = document.createElement('a');
      link.href = srcToDraw;
      link.download = `promptpay-qr-${shopSettings.shopName}.jpg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }

    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('QR image load failed'));
        img.src = srcToDraw;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 560;
      canvas.height = 700;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Navy Thai QR header
      ctx.fillStyle = '#113f67';
      ctx.fillRect(0, 0, canvas.width, 84);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 24px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText('THAI QR PAYMENT · พร้อมเพย์', canvas.width / 2, 52);

      // PromptPay badge box
      ctx.strokeStyle = '#113f67';
      ctx.lineWidth = 2;
      ctx.strokeRect(180, 108, 200, 38);
      ctx.fillStyle = '#113f67';
      ctx.font = '700 20px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText('PromptPay', canvas.width / 2, 134);

      // QR image
      ctx.drawImage(img, 120, 166, 320, 320);

      // Exact Amount & Account Details
      if (typeof amount === 'number' && amount > 0) {
        ctx.fillStyle = '#92400e';
        ctx.font = '700 30px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(`ยอดโอน ${amount} บาท`, canvas.width / 2, 528);
      }
      ctx.fillStyle = '#09090b';
      ctx.font = '700 22px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText(qrAccountName, canvas.width / 2, 574);

      ctx.fillStyle = '#52525b';
      ctx.font = '500 18px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText(`${qrBankName} · ${qrPhone}`, canvas.width / 2, 608);
      if (orderCode) {
        ctx.fillText(`บิลอ้างอิง: ${orderCode}`, canvas.width / 2, 642);
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `promptpay-${orderCode || (amount ? `${amount}baht` : 'qr')}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      const link = document.createElement('a');
      link.href = srcToDraw;
      link.download = `promptpay-qr-${amount || 'bill'}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const validationErr = validateInputs();
    if (validationErr) {
      setFormError(validationErr);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitOrder({
        customerName: customerName.trim(),
        phone: phone.trim(),
        locationNote: locationNote.trim(),
        note: note.trim(),
        paymentMethod,
        paymentSlipUrl: paymentMethod === 'promptpay_qr' ? paymentSlipUrl : '',
        transferTimeNote:
          paymentMethod === 'promptpay_qr' ? transferTimeNote.trim() : '',
      });
      setPaymentSlipUrl('');
      setTransferTimeNote('');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกออเดอร์ได้ กรุณาลองใหม่อีกครั้ง';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const threshold = Math.max(1, shopSettings.freeDeliveryThreshold);
  const freeProgressPct =
    shopSettings.freeDeliveryThreshold === 0
      ? 100
      : Math.min(100, Math.round((pricing.subtotal / threshold) * 100));

  return (
    <section
      id="schedule"
      className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 lg:py-14 border-t border-zinc-200/80 space-y-12"
    >
      {/* Daily Schedule & Live Capacity */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-amber-800">
              รอบจัดส่ง · {shopSettings.dailyTargetLabel}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
              เลือกวันรับ ({shopSettings.deliveryTimeWindow})
            </h2>
          </div>
          <p className="text-sm text-zinc-600 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-zinc-500 shrink-0" />
            <span>{shopSettings.cutoffText}</span>
          </p>
        </div>

        {quotasList.length === 0 ? (
          <div className="p-8 bg-white border border-zinc-200 rounded-xl text-center text-sm text-zinc-500">
            ขณะนี้ร้านค้ายังไม่ได้เปิดรอบวันจัดส่งครับ
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
            {quotasList.map((quota) => {
              const remaining = Math.max(0, quota.maxSets - quota.reservedSets);
              const pct = Math.min(
                100,
                Math.round((quota.reservedSets / Math.max(1, quota.maxSets)) * 100),
              );
              const isSelected = selectedDate === quota.dateKey;
              const closed = !quota.isOpen || remaining === 0;

              return (
                <button
                  key={quota.dateKey}
                  type="button"
                  onClick={() => onSelectDate(quota.dateKey)}
                  className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white border-amber-700 ring-1 ring-amber-700'
                      : 'bg-white border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <p className="text-xs text-zinc-500">{quota.cutoffLabel}</p>
                      <p className="font-display text-lg font-semibold text-zinc-900 mt-0.5">
                        {quota.shortLabel}
                      </p>
                      <p className="text-xs text-zinc-600 mt-0.5">
                        {quota.timeWindow || shopSettings.deliveryTimeWindow}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        closed
                          ? 'text-zinc-500'
                          : isSelected
                            ? 'text-amber-800'
                            : 'text-emerald-700'
                      }`}
                    >
                      {closed
                        ? 'ปิดรับ / เต็มแล้ว'
                        : isSelected
                          ? 'เลือกวันนี้แล้ว'
                          : `ว่าง ${remaining} ชุด`}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          closed ? 'bg-zinc-400' : 'bg-amber-700'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                      <span>จองแล้ว {quota.reservedSets} ชุด</span>
                      <span>โควตา {quota.maxSets} ชุด</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Delivery Terms + Order Builder Grid */}
      <div
        id="delivery"
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2.5 text-zinc-900">
              <Truck className="w-5 h-5 text-amber-700 shrink-0" />
              <h3 className="font-display text-lg font-semibold">
                เงื่อนไขการจัดส่ง ({shopSettings.addressText})
              </h3>
            </div>

            <div className="space-y-3 text-sm text-zinc-700 leading-relaxed">
              <div className="p-3.5 rounded-lg bg-neutral-50 border border-zinc-200/80 space-y-1">
                <p className="font-semibold text-zinc-900 tabular-nums">
                  สั่งยอดรวม {shopSettings.freeDeliveryThreshold} บาทขึ้นไป ส่งฟรี!
                </p>
                <p className="text-xs text-zinc-600">
                  จัดส่งตรงถึงหน้าบ้านหรือที่ทำงานใน{shopSettings.addressText} ({shopSettings.deliveryTimeWindow})
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-neutral-50 border border-zinc-200/80 space-y-1">
                <p className="font-semibold text-zinc-900 tabular-nums">
                  สั่งไม่ถึง {shopSettings.freeDeliveryThreshold} บาท ค่าส่ง {shopSettings.deliveryFeePickup}–{shopSettings.deliveryFeeStandard} บาท
                </p>
                <p className="text-xs text-zinc-600 tabular-nums">
                  ส่งถึงจุดในพื้นที่ {shopSettings.deliveryFeeStandard} บาท หรือเลือกนัดรับจุดใกล้เคียง {shopSettings.deliveryFeePickup} บาท
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-zinc-600 tabular-nums">
                  สิทธิ์ส่งฟรี ({shopSettings.freeDeliveryThreshold} บาทขึ้นไป)
                </span>
                <span
                  className={`tabular-nums ${
                    pricing.isFreeDelivery ? 'text-emerald-700' : 'text-amber-800'
                  }`}
                >
                  {pricing.isFreeDelivery
                    ? 'ครบเกณฑ์ส่งฟรีแล้ว (0 ฿)'
                    : pricing.totalItems === 0
                      ? 'เลือกอาหารเพื่อคำนวณ'
                      : `เพิ่มอีก ${pricing.amountToFreeDelivery} บาท เพื่อส่งฟรี`}
                </span>
              </div>
              <div className="h-2 w-full bg-zinc-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    pricing.isFreeDelivery ? 'bg-emerald-600' : 'bg-amber-600'
                  }`}
                  style={{ width: `${freeProgressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="bg-zinc-900 text-zinc-100 rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <p className="text-xs text-zinc-400">ช่องทางสั่งซื้อด่วน</p>
              <h3 className="font-display text-lg font-semibold">
                โทรสั่งตรงกับ {shopSettings.ownersName}
              </h3>
              <p className="text-sm text-zinc-300 leading-relaxed">
                สะดวกสั่งทางโทรศัพท์หรือทักแชตแจ้งรายละเอียดได้เลย ทำสดใหม่ทุกวันครับ
              </p>
            </div>
            <a
              href={telHref}
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-3 text-sm font-semibold text-zinc-900 bg-white rounded-lg hover:bg-zinc-100 transition-colors min-h-[44px]"
            >
              <Phone className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="tabular-nums">โทร {shopSettings.phoneDisplay}</span>
            </a>
          </div>
        </div>

        {/* Right: Order Form / Receipt */}
        <div id="order-form" className="lg:col-span-7">
          {lastSubmittedOrder ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
                  <div>
                    <p className="text-xs text-zinc-500">บันทึกออเดอร์สำเร็จแล้ว</p>
                    <h3 className="font-display text-xl font-bold text-zinc-900 tabular-nums">
                      รหัสออเดอร์ {lastSubmittedOrder.orderCode}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearReceipt}
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline underline-offset-4 cursor-pointer"
                >
                  สั่งรายการใหม่
                </button>
              </div>

              <div className="bg-neutral-50 border border-zinc-200 rounded-lg p-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-zinc-500">ผู้รับ / เบอร์โทร</span>
                  <span className="font-medium text-zinc-900 text-right tabular-nums">
                    {lastSubmittedOrder.customerName} ({lastSubmittedOrder.phone})
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-zinc-500">รอบจัดส่ง</span>
                  <span className="font-medium text-zinc-900 text-right">
                    {getQuotaDateDisplay(lastSubmittedOrder.deliveryDate, quotasList).fullLabel} ·{' '}
                    {lastSubmittedOrder.deliveryTimeLabel || shopSettings.deliveryTimeWindow}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-zinc-500">จุดส่ง</span>
                  <span className="font-medium text-zinc-900 text-right max-w-[32ch]">
                    {lastSubmittedOrder.locationNote}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-zinc-200 flex justify-between items-baseline">
                  <span className="font-semibold text-zinc-900">ยอดชำระรวมค่าส่ง</span>
                  <span className="text-lg font-bold text-amber-800 tabular-nums">
                    {lastSubmittedOrder.grandTotal} บาท
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-xs pt-1">
                  <span className="text-zinc-500">วิธีชำระเงิน</span>
                  <span className="font-semibold text-zinc-900 text-right">
                    {lastSubmittedOrder.paymentMethod === 'promptpay_qr'
                      ? 'โอนเงิน PromptPay QR'
                      : 'ชำระปลายทาง / เงินสด'}{' '}
                    ·{' '}
                    {
                      PAYMENT_STATUS_META[
                        lastSubmittedOrder.paymentStatus || 'unpaid'
                      ].label
                    }
                  </span>
                </div>
              </div>

              {/* PromptPay QR & Late Slip Upload on Post-Order Receipt */}
              {lastSubmittedOrder.paymentMethod === 'promptpay_qr' &&
                !lastSubmittedOrder.paymentSlipUrl && (
                  <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-4 items-center">
                      <div className="w-44 rounded-xl overflow-hidden border border-zinc-300 bg-white shrink-0">
                        <div className="bg-[#113f67] text-white text-center py-1.5 px-2 text-[11px] font-bold tracking-wide">
                          THAI QR PAYMENT
                        </div>
                        <div className="p-2 text-center space-y-1">
                          <p className="text-[10px] font-bold text-[#113f67]">
                            พร้อมเพย์ · PromptPay
                          </p>
                          <img
                            src={receiptQrDataUrl || qrImageSrc}
                            alt={`QR PromptPay ยอด ${lastSubmittedOrder.grandTotal} บาท`}
                            referrerPolicy="no-referrer"
                            className="w-36 h-36 mx-auto object-contain"
                          />
                          {receiptQrDataUrl && (
                            <p className="text-xs font-bold text-amber-800 tabular-nums">
                              ยอด {lastSubmittedOrder.grandTotal} บาท
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="space-y-2 text-xs text-zinc-700 flex-1">
                        <p className="font-bold text-sm text-zinc-900 tabular-nums">
                          สแกนโอนยอดตามบิล {lastSubmittedOrder.grandTotal} บาท
                        </p>
                        {receiptQrDataUrl && (
                          <p className="text-[11px] text-emerald-700 font-medium">
                            คิวอาร์โค้ดนี้ล็อกยอดเงิน {lastSubmittedOrder.grandTotal} บาทตามบิลให้อัตโนมัติแล้ว
                          </p>
                        )}
                        <p>
                          ชื่อบัญชี: <strong>{qrAccountName}</strong>
                        </p>
                        <p>
                          ธนาคาร: <strong>{qrBankName}</strong> ·{' '}
                          <span className="tabular-nums">{qrPhone}</span>
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadQrImage(
                                receiptQrDataUrl,
                                lastSubmittedOrder.grandTotal,
                                lastSubmittedOrder.orderCode,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              บันทึกรูป QR ({lastSubmittedOrder.grandTotal} ฿)
                            </span>
                          </button>
                          <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer">
                            {slipBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>แนบสลิปโอนเงินตอนนี้</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) =>
                                handleUploadSlip(e, lastSubmittedOrder.id)
                              }
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

              {lastSubmittedOrder.paymentSlipUrl && (
                <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/50 flex items-center gap-3 text-xs text-emerald-900">
                  <img
                    src={lastSubmittedOrder.paymentSlipUrl}
                    alt="สลิปโอนเงิน"
                    className="w-12 h-16 object-cover rounded border border-emerald-200 shrink-0"
                  />
                  <div>
                    <p className="font-semibold">แนบสลิปโอนเงินเรียบร้อยแล้ว</p>
                    <p className="text-emerald-700">
                      ทางร้านจะตรวจสอบยอดและยืนยันออเดอร์ให้โดยเร็วครับ
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCopyReceipt(lastSubmittedOrder)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer min-h-[44px]"
                >
                  {copiedReceipt ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>คัดลอกข้อความเรียบร้อย</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>คัดลอกสรุปส่งแชตแจ้งร้าน</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onPrintOrder(lastSubmittedOrder)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer min-h-[44px]"
                >
                  <Printer className="w-4 h-4 text-amber-700" />
                  <span>พิมพ์บิล / บันทึกรูปบิล</span>
                </button>
                <a
                  href={telHref}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors min-h-[44px]"
                >
                  <Phone className="w-4 h-4 text-amber-700" />
                  <span>โทรยืนยันด่วน {shopSettings.phoneDisplay}</span>
                </a>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleFormSubmit}
              className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-1">
                <p className="text-xs font-medium text-amber-800">
                  แบบฟอร์มแจ้งรายละเอียดสั่งจอง
                </p>
                <h3 className="font-display text-xl font-bold text-zinc-900">
                  กรอกข้อมูลจัดส่ง ({shopSettings.addressText})
                </h3>
              </div>

              <div className="bg-neutral-50 border border-zinc-200/80 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-600">
                  <span>รายการที่เลือก ({pricing.totalItems} ชุด)</span>
                  <span className="tabular-nums">
                    ยอดอาหาร {pricing.subtotal} บาท
                  </span>
                </div>

                {pricing.totalItems === 0 ? (
                  <p className="text-sm text-zinc-500">
                    ยังไม่ได้เลือกเมนู — กดเพิ่มอาหารจากรายการด้านบนได้เลยครับ
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-200/70">
                    {menuItems.map((item) => {
                      const q = cart[item.id] ?? 0;
                      if (q === 0 || !item.isAvailable) return null;
                      return (
                        <div
                          key={item.id}
                          className="py-2 flex items-center justify-between gap-3 text-sm"
                        >
                          <span className="text-zinc-800 font-medium truncate">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="inline-flex items-center border border-zinc-300 rounded bg-white">
                              <button
                                type="button"
                                onClick={() => onUpdateItem(item.id, -1)}
                                className="px-2 py-0.5 text-xs text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                                aria-label={`ลด ${item.name}`}
                              >
                                −
                              </button>
                              <span className="px-2 text-xs font-semibold tabular-nums">
                                {q}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateItem(item.id, 1)}
                                className="px-2 py-0.5 text-xs text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                                aria-label={`เพิ่ม ${item.name}`}
                              >
                                +
                              </button>
                            </div>
                            <span className="w-14 text-right font-semibold text-zinc-900 tabular-nums">
                              {q * item.price} ฿
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {pricing.totalItems > 0 && !pricing.isFreeDelivery && (
                  <div className="pt-2 border-t border-zinc-200/80 space-y-2">
                    <p className="text-xs font-medium text-zinc-700 tabular-nums">
                      ยอดยังไม่ถึง {shopSettings.freeDeliveryThreshold} บาท กรุณาเลือกรูปแบบรับสินค้า:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeUnderThresholdMethod('delivery_standard')}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                          underThresholdMethod === 'delivery_standard'
                            ? 'bg-white border-amber-700 text-amber-900'
                            : 'bg-white border-zinc-200 text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        ส่งตรงพื้นที่ให้บริการ (+{shopSettings.deliveryFeeStandard} บาท)
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeUnderThresholdMethod('pickup')}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                          underThresholdMethod === 'pickup'
                            ? 'bg-white border-amber-700 text-amber-900'
                            : 'bg-white border-zinc-200 text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        นัดรับจุดใกล้เคียง (+{shopSettings.deliveryFeePickup} บาท)
                      </button>
                    </div>
                  </div>
                )}

                {pricing.totalItems > 0 && (
                  <div className="pt-2 border-t border-zinc-200 flex items-center justify-between text-sm">
                    <span className="text-zinc-600">
                      ค่าส่ง:{' '}
                      <strong className="text-zinc-900 tabular-nums">
                        {pricing.deliveryFee === 0
                          ? `ฟรี (ยอด ${shopSettings.freeDeliveryThreshold}+ ฿)`
                          : `${pricing.deliveryFee} บาท`}
                      </strong>
                    </span>
                    <span className="font-bold text-base text-zinc-900 tabular-nums">
                      รวมทั้งสิ้น {pricing.grandTotal} บาท
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="customerName"
                    className="block text-sm font-medium text-zinc-800"
                  >
                    1. ชื่อผู้ติดต่อ
                  </label>
                  <input
                    id="customerName"
                    type="text"
                    required
                    maxLength={100}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="เช่น คุณแอน / พี่บอย"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="customerPhone"
                    className="block text-sm font-medium text-zinc-800"
                  >
                    เบอร์โทรติดต่อ
                  </label>
                  <input
                    id="customerPhone"
                    type="tel"
                    required
                    maxLength={20}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08X-XXX-XXXX"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700 tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="deliveryDateSelect"
                  className="block text-sm font-medium text-zinc-800"
                >
                  2. วันที่ต้องการรับ
                </label>
                <select
                  id="deliveryDateSelect"
                  value={selectedDate}
                  onChange={(e) => onSelectDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
                >
                  {quotasList.map((d) => (
                    <option key={d.dateKey} value={d.dateKey}>
                      {d.fullLabel} · {d.timeWindow || shopSettings.deliveryTimeWindow}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="locationNote"
                  className="block text-sm font-medium text-zinc-800"
                >
                  3. จุดส่ง / ปักหมุดโลเคชัน ({shopSettings.addressText})
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3" />
                  <textarea
                    id="locationNote"
                    required
                    rows={2}
                    maxLength={300}
                    value={locationNote}
                    onChange={(e) => setLocationNote(e.target.value)}
                    placeholder="เช่น หน้าโรงพยาบาลสุรินทร์ / อนุสาวรีย์พระยาสุรินทร์ภักดี / ซอย..."
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="orderNote"
                  className="block text-sm font-medium text-zinc-800"
                >
                  หมายเหตุเพิ่มเติม (ถ้ามี)
                </label>
                <input
                  id="orderNote"
                  type="text"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น ไม่ใส่ผักชี / ฝากไว้หน้าป้อมยาม"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700 focus:ring-1 focus:ring-amber-700"
                />
              </div>

              {/* 4. Payment Method (PromptPay QR vs COD) */}
              <div className="space-y-3 pt-2 border-t border-zinc-200/80">
                <span className="block text-sm font-medium text-zinc-800">
                  4. วิธีชำระเงิน
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('promptpay_qr')}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'promptpay_qr'
                        ? 'bg-amber-50/40 border-amber-700 ring-1 ring-amber-700 text-zinc-900'
                        : 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-300'
                    }`}
                  >
                    <QrCode
                      className={`w-5 h-5 shrink-0 ${
                        paymentMethod === 'promptpay_qr'
                          ? 'text-amber-700'
                          : 'text-zinc-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">
                        โอนเงินผ่าน QR PromptPay
                      </p>
                      <p className="text-xs text-zinc-500">
                        สแกนจ่าย & แนบสลิปได้ทันที
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash_on_delivery')}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      paymentMethod === 'cash_on_delivery'
                        ? 'bg-amber-50/40 border-amber-700 ring-1 ring-amber-700 text-zinc-900'
                        : 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-300'
                    }`}
                  >
                    <Banknote
                      className={`w-5 h-5 shrink-0 ${
                        paymentMethod === 'cash_on_delivery'
                          ? 'text-amber-700'
                          : 'text-zinc-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">
                        จ่ายเงินสดปลายทาง
                      </p>
                      <p className="text-xs text-zinc-500">
                        ชำระตอนรับอาหารหน้างาน
                      </p>
                    </div>
                  </button>
                </div>

                {paymentMethod === 'promptpay_qr' && (
                  <div className="p-4 sm:p-5 rounded-xl border border-zinc-200 bg-neutral-50 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                      <div className="w-44 sm:w-48 bg-white border border-zinc-300 rounded-xl overflow-hidden shrink-0">
                        <div className="bg-[#113f67] text-white text-center py-1.5 px-2 text-[11px] font-bold tracking-wide">
                          THAI QR PAYMENT
                        </div>
                        <div className="p-2.5 text-center space-y-1">
                          <p className="text-[11px] font-bold text-[#113f67]">
                            พร้อมเพย์ · PromptPay
                          </p>
                          <img
                            src={checkoutQrDataUrl || qrImageSrc}
                            alt={`PromptPay QR ${qrAccountName}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-auto rounded object-contain mx-auto"
                          />
                          {checkoutQrDataUrl && pricing.totalItems > 0 && (
                            <p className="text-xs font-bold text-amber-800 tabular-nums pt-0.5">
                              ยอดสแกน {pricing.grandTotal} บาท
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex-1 space-y-2.5 text-sm text-zinc-700 w-full">
                        <div>
                          <p className="text-xs text-zinc-500">
                            สแกนจ่ายพร้อมเพย์ (คิดยอดตามบิลอัตโนมัติ)
                          </p>
                          <p className="font-display text-base font-bold text-zinc-900">
                            {qrAccountName}
                          </p>
                          <p className="text-xs text-zinc-600">
                            {qrBankName} · พร้อมเพย์{' '}
                            <span className="font-semibold tabular-nums text-zinc-900">
                              {qrPhone}
                            </span>
                          </p>
                          {bankAcc && (
                            <p className="text-xs text-zinc-600 tabular-nums">
                              เลขที่บัญชี:{' '}
                              <strong className="text-zinc-900">{bankAcc}</strong>
                            </p>
                          )}
                        </div>

                        {pricing.totalItems > 0 ? (
                          <div className="p-2.5 rounded-lg bg-white border border-amber-300 flex items-center justify-between gap-2">
                            <div className="text-xs">
                              <span className="text-zinc-600 block">
                                ยอดโอนที่ใส่ใน QR แล้ว
                              </span>
                              {checkoutQrDataUrl && (
                                <span className="text-[11px] text-emerald-700 font-medium">
                                  สแกนแล้วขึ้นยอดทันที ไม่ต้องพิมพ์เอง
                                </span>
                              )}
                            </div>
                            <span className="text-base font-bold text-amber-800 tabular-nums shrink-0">
                              {pricing.grandTotal} บาท
                            </span>
                          </div>
                        ) : (
                          <p className="text-xs text-zinc-500">
                            เลือกเมนูด้านบน ระบบจะคำนวณและใส่ยอดเงินลงใน QR ให้อัตโนมัติครับ
                          </p>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadQrImage(
                                checkoutQrDataUrl,
                                pricing.totalItems > 0
                                  ? pricing.grandTotal
                                  : undefined,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {pricing.totalItems > 0
                                ? `บันทึกรูป QR (${pricing.grandTotal} ฿)`
                                : 'บันทึกรูป QR โอนเงิน'}
                            </span>
                          </button>

                          <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer">
                            {slipBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {paymentSlipUrl
                                ? 'เปลี่ยนรูปสลิปโอนเงิน'
                                : 'แนบสลิปโอนเงิน'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleUploadSlip(e)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {paymentSlipUrl ? (
                          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={paymentSlipUrl}
                                alt="ตัวอย่างสลิปโอนเงิน"
                                className="w-10 h-12 rounded object-cover border border-emerald-300 shrink-0"
                              />
                              <div className="text-xs text-emerald-900 min-w-0">
                                <p className="font-semibold flex items-center gap-1">
                                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span>แนบสลิปแล้ว</span>
                                </p>
                                <p className="text-[11px] text-emerald-700 truncate">
                                  พร้อมส่งให้ร้านตรวจสอบทันทีที่กดสั่งจอง
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPaymentSlipUrl('')}
                              aria-label="ลบรูปสลิป"
                              className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <p className="text-[11px] text-zinc-500">
                            * สามารถแนบสลิปตอนนี้ หรือสั่งจองก่อนแล้วแนบสลิปย้อนหลังในหน้าสรุปออเดอร์ก็ได้ครับ
                          </p>
                        )}

                        <input
                          type="text"
                          maxLength={100}
                          value={transferTimeNote}
                          onChange={(e) => setTransferTimeNote(e.target.value)}
                          placeholder="เวลาโอน / 4 ตัวท้ายบัญชีผู้โอน (ถ้ามี เช่น โอน 11.20 น.)"
                          className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="pt-2 space-y-2">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="submit"
                    disabled={submitting || pricing.totalItems === 0 || isSelectedDateClosed}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm sm:text-base font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:bg-zinc-300 disabled:text-zinc-500 transition-colors cursor-pointer disabled:cursor-not-allowed min-h-[44px]"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>ยืนยันสั่งจองออนไลน์</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyChat}
                    disabled={pricing.totalItems === 0}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                  >
                    {copiedChat ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" />
                        <span>คัดลอกข้อความแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-zinc-600" />
                        <span>คัดลอกข้อความส่งแชต</span>
                      </>
                    )}
                  </button>
                </div>
                {!user && (
                  <p className="text-[11px] text-zinc-500">
                    * สั่งจองได้ทันทีโดยไม่ต้องล็อกอิน กดยืนยันแล้วจะได้ใบสรุปออเดอร์และ QR สแกนจ่ายตามยอดบิลทันทีครับ
                  </p>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
