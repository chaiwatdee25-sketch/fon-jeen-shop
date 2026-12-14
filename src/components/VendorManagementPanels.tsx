import { useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  Check,
  CalendarPlus,
  Save,
  Loader2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  DEFAULT_MAX_DAILY_SETS,
  DEFAULT_MENU_ITEMS,
  DEFAULT_SHOP_SETTINGS,
  formatThaiDateLabels,
} from '../data/menuData';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  DailyQuotaRecord,
  MenuItem,
  ShopSettings,
} from '../types/shop';
import { compressImageFileToDataUrl } from '../utils/imageCompression';
import { resolveAssetUrl } from '../utils/assetUrl';
import {
  decodeQrPayloadFromImageSrc,
  resolveDynamicPromptPayPayload,
} from '../utils/promptPayQr';
import { MenuImage } from './MenuImage';

interface MenuManagerPanelProps {
  menuItems: MenuItem[];
}

export function MenuManagerPanel({ menuItems }: MenuManagerPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [categoryLabel, setCategoryLabel] = useState('เมนูหลัก');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('40');
  const [imageUrl, setImageUrl] = useState(
    DEFAULT_MENU_ITEMS[0].imageUrl,
  );
  const [countsTowardQuota, setCountsTowardQuota] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [sortOrder, setSortOrder] = useState('1');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const openNewForm = () => {
    setEditingId(null);
    setName('');
    setCategoryLabel('เมนูเพิ่มเติม');
    setSubtitle('สั่งเพิ่มความอร่อย');
    setDescription('');
    setPrice('30');
    setImageUrl(DEFAULT_MENU_ITEMS[0].imageUrl);
    setCountsTowardQuota(false);
    setIsAvailable(true);
    setSortOrder(String(menuItems.length + 1));
    setShowForm(true);
    setFeedback(null);
  };

  const openEditForm = (item: MenuItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCategoryLabel(item.categoryLabel);
    setSubtitle(item.subtitle);
    setDescription(item.description);
    setPrice(String(item.price));
    setImageUrl(item.imageUrl);
    setCountsTowardQuota(item.countsTowardQuota);
    setIsAvailable(item.isAvailable);
    setSortOrder(String(item.sortOrder));
    setShowForm(true);
    setFeedback(null);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setImageUrl(compressed);
      setFeedback('อัปโหลดและย่อรูปภาพเรียบร้อยแล้ว');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseInt(price, 10);
    const parsedSort = parseInt(sortOrder, 10);
    if (!name.trim() || Number.isNaN(parsedPrice) || parsedPrice < 1) {
      setFeedback('กรุณาระบุชื่อเมนูและราคาที่ถูกต้อง (อย่างน้อย 1 บาท)');
      return;
    }

    setBusy(true);
    setFeedback(null);
    const targetRef = editingId
      ? doc(db, 'menuItems', editingId)
      : doc(collection(db, 'menuItems'));

    try {
      await setDoc(targetRef, {
        name: name.trim().slice(0, 120),
        categoryLabel: (categoryLabel.trim() || 'เมนู').slice(0, 80),
        subtitle: subtitle.trim().slice(0, 120),
        description: description.trim().slice(0, 400),
        price: Math.min(10000, Math.max(1, parsedPrice)),
        imageUrl: imageUrl.trim() || DEFAULT_MENU_ITEMS[0].imageUrl,
        countsTowardQuota,
        isAvailable,
        sortOrder: Number.isNaN(parsedSort) ? 1 : Math.max(0, parsedSort),
        updatedAt: serverTimestamp(),
      });
      setShowForm(false);
      setFeedback('บันทึกข้อมูลเมนูเรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `menuItems/${targetRef.id}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMenu = async (itemId: string) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'menuItems', itemId));
      setConfirmDeleteId(null);
      setFeedback('ลบเมนูออกจากหน้าร้านแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `menuItems/${itemId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDefaultMenu = async () => {
    setBusy(true);
    try {
      for (const item of DEFAULT_MENU_ITEMS) {
        await setDoc(doc(db, 'menuItems', item.id), {
          name: item.name,
          categoryLabel: item.categoryLabel,
          subtitle: item.subtitle,
          description: item.description,
          price: item.price,
          imageUrl: item.imageUrl,
          countsTowardQuota: item.countsTowardQuota,
          isAvailable: item.isAvailable,
          sortOrder: item.sortOrder,
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback('นำเข้าเมนูมาตรฐานเข้าระบบแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'menuItems');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-zinc-900">
            จัดการรายการอาหาร ราคา และรูปภาพ
          </h3>
          <p className="text-xs text-zinc-500">
            เพิ่ม ลบ แก้ไขราคา หรือเปลี่ยนรูปภาพอาหารได้ทันที
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSeedDefaultMenu}
            disabled={busy}
            className="px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
          >
            รีเซตเมนูเริ่มต้น
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มเมนูใหม่</span>
          </button>
        </div>
      </div>

      {feedback && (
        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          {feedback}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleSaveMenu}
          className="p-5 rounded-xl border border-amber-300 bg-amber-50/30 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-zinc-900">
              {editingId ? 'แก้ไขเมนูอาหาร' : 'เพิ่มเมนูอาหารใหม่'}
            </h4>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
            >
              ยกเลิก
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                ชื่อเมนูอาหาร
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                placeholder="เช่น ขนมจีนน้ำยาป่า"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                ราคาต่อชุด (บาท)
              </label>
              <input
                type="number"
                required
                min={1}
                max={10000}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                หมวดหมู่
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                คำโปรยย่อย
              </label>
              <input
                type="text"
                maxLength={120}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                placeholder="เช่น ชุดปกติ + ผักสดครบชุด"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              รายละเอียดเมนู
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-4 aspect-[4/3] rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100">
              <MenuImage src={imageUrl} alt={name || 'ตัวอย่างรูปเมนู'} />
            </div>
            <div className="sm:col-span-8 space-y-2.5">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-amber-700" />
                <span>อัปโหลดรูปภาพอาหารใหม่จากเครื่อง</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-500 block">
                  หรือระบุลิงก์รูปภาพ (URL)
                </label>
                <input
                  type="text"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder={
                    imageUrl.startsWith('data:')
                      ? 'อัปโหลดรูปจากเครื่องเรียบร้อยแล้ว'
                      : 'https://...'
                  }
                  className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-zinc-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="rounded border-zinc-300 text-amber-700"
              />
              <span>แสดงขายบนหน้าร้าน</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={countsTowardQuota}
                onChange={(e) => setCountsTowardQuota(e.target.checked)}
                className="rounded border-zinc-300 text-amber-700"
              />
              <span>นับจำนวนชุดเข้าโควตาจำกัดต่อวัน</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <span>ลำดับการแสดงผล:</span>
              <input
                type="number"
                min={0}
                max={999}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-16 px-2 py-1 text-xs bg-white border border-zinc-300 rounded tabular-nums"
              />
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>บันทึกเมนู</span>
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2.5">
        {menuItems.map((item) => (
          <div
            key={item.id}
            className="p-3.5 rounded-xl border border-zinc-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-20 h-15 rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
                <MenuImage src={item.imageUrl} alt={item.name} />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs text-zinc-500">
                  {item.categoryLabel} ·{' '}
                  {item.isAvailable ? 'เปิดขายอยู่' : 'ซ่อนชั่วคราว'}
                </p>
                <p className="text-sm font-semibold text-zinc-900 truncate">
                  {item.name}
                </p>
                <p className="text-sm font-bold text-amber-800 tabular-nums">
                  {item.price} บาท / ชุด
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openEditForm(item)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>แก้ไข</span>
              </button>

              {confirmDeleteId === item.id ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteMenu(item.id)}
                    className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                  >
                    ยืนยันลบ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-2 py-1.5 text-xs text-zinc-600 hover:text-zinc-900 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(item.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ลบ</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ShopAndScheduleManagerPanelProps {
  shopSettings: ShopSettings;
  quotasList: DailyQuotaRecord[];
}

export function ShopAndScheduleManagerPanel({
  shopSettings,
  quotasList,
}: ShopAndScheduleManagerPanelProps) {
  const [form, setForm] = useState<ShopSettings>({
    ...DEFAULT_SHOP_SETTINGS,
    ...shopSettings,
  });
  const [newDateKey, setNewDateKey] = useState('2026-12-22');
  const [newShortLabel, setNewShortLabel] = useState(
    formatThaiDateLabels('2026-12-22').shortLabel,
  );
  const [newFullLabel, setNewFullLabel] = useState(
    formatThaiDateLabels('2026-12-22').fullLabel,
  );
  const [newCutoffLabel, setNewCutoffLabel] = useState(
    formatThaiDateLabels('2026-12-22').cutoffLabel,
  );
  const [newTimeWindow, setNewTimeWindow] = useState(
    shopSettings.deliveryTimeWindow,
  );
  const [newMaxSets, setNewMaxSets] = useState(String(DEFAULT_MAX_DAILY_SETS));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, 760, 0.8);
      const decoded = await decodeQrPayloadFromImageSrc(compressed);
      if (decoded && decoded.startsWith('000201')) {
        setForm((prev) => ({
          ...prev,
          promptPayQrUrl: compressed,
          promptPayBasePayload: decoded.slice(0, 512),
        }));
        setFeedback(
          'อัปโหลดรูป QR และดึงรหัส PromptPay อัตโนมัติเรียบร้อยแล้ว (รองรับคิดยอดตามบิล) กดบันทึกข้อมูลร้านเพื่อใช้งาน',
        );
      } else {
        setForm((prev) => ({
          ...prev,
          promptPayQrUrl: compressed,
          promptPayBasePayload: '',
        }));
        setFeedback(
          'อัปโหลดรูป QR เรียบร้อยแล้ว (หากต้องการให้คิดยอดตามบิลอัตโนมัติ กรุณากรอกเบอร์พร้อมเพย์ 10 หลักเต็มด้านบน)',
        );
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูป QR ได้',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, 960, 0.78);
      setForm((prev) => ({ ...prev, heroImageUrl: compressed }));
      setFeedback('อัปโหลดรูปภาพหน้าแรกเรียบร้อยแล้ว กดบันทึกข้อมูลร้านเพื่อใช้งาน');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveShopSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await setDoc(doc(db, 'shopSettings', 'main'), {
        shopName: form.shopName.trim() || DEFAULT_SHOP_SETTINGS.shopName,
        ownersName: form.ownersName.trim() || DEFAULT_SHOP_SETTINGS.ownersName,
        phoneDisplay:
          form.phoneDisplay.trim() || DEFAULT_SHOP_SETTINGS.phoneDisplay,
        addressText:
          form.addressText.trim() || DEFAULT_SHOP_SETTINGS.addressText,
        deliveryTimeWindow:
          form.deliveryTimeWindow.trim() ||
          DEFAULT_SHOP_SETTINGS.deliveryTimeWindow,
        cutoffText: form.cutoffText.trim() || DEFAULT_SHOP_SETTINGS.cutoffText,
        heroSubtitle: form.heroSubtitle.trim(),
        heroImageUrl:
          form.heroImageUrl.trim() || DEFAULT_SHOP_SETTINGS.heroImageUrl,
        freeDeliveryThreshold: Math.max(
          0,
          Number(form.freeDeliveryThreshold) || 0,
        ),
        deliveryFeeStandard: Math.max(0, Number(form.deliveryFeeStandard) || 0),
        deliveryFeePickup: Math.max(0, Number(form.deliveryFeePickup) || 0),
        dailyTargetLabel:
          form.dailyTargetLabel.trim() ||
          DEFAULT_SHOP_SETTINGS.dailyTargetLabel,
        promptPayQrUrl: (
          (form.promptPayQrUrl || '').trim() ||
          DEFAULT_SHOP_SETTINGS.promptPayQrUrl ||
          ''
        ).slice(0, 350000),
        promptPayAccountName: (
          (form.promptPayAccountName || '').trim() ||
          DEFAULT_SHOP_SETTINGS.promptPayAccountName ||
          ''
        ).slice(0, 120),
        promptPayBankName: (
          (form.promptPayBankName || '').trim() ||
          DEFAULT_SHOP_SETTINGS.promptPayBankName ||
          ''
        ).slice(0, 120),
        promptPayNumber: (form.promptPayNumber || '').trim().slice(0, 60),
        bankAccountNumber: (form.bankAccountNumber || '').trim().slice(0, 60),
        promptPayBasePayload: (form.promptPayBasePayload || '')
          .trim()
          .slice(0, 512),
        updatedAt: serverTimestamp(),
      });
      setFeedback('บันทึกข้อมูลพื้นฐานร้านและรอบเวลาเรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'shopSettings/main');
    } finally {
      setBusy(false);
    }
  };

  const handleDateInputChange = (val: string) => {
    setNewDateKey(val);
    const labels = formatThaiDateLabels(val);
    setNewShortLabel(labels.shortLabel);
    setNewFullLabel(labels.fullLabel);
    setNewCutoffLabel(labels.cutoffLabel);
  };

  const handleAddOrUpdateDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^20[2-9][0-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(newDateKey)) {
      setFeedback('กรุณาเลือกวันที่ให้ถูกต้อง (ค.ศ. 2020 ขึ้นไป)');
      return;
    }
    setBusy(true);
    setFeedback(null);
    const existing = quotasList.find((q) => q.dateKey === newDateKey);
    try {
      await setDoc(doc(db, 'dailyQuotas', newDateKey), {
        dateKey: newDateKey,
        shortLabel: newShortLabel.trim() || newDateKey,
        fullLabel: newFullLabel.trim() || newDateKey,
        cutoffLabel: newCutoffLabel.trim(),
        timeWindow: newTimeWindow.trim() || form.deliveryTimeWindow,
        reservedSets: existing?.reservedSets ?? 0,
        maxSets: Math.min(500, Math.max(1, parseInt(newMaxSets, 10) || 60)),
        isOpen: existing?.isOpen ?? true,
        lastOrderId: existing?.lastOrderId || 'vendor_schedule',
        updatedAt: serverTimestamp(),
      });
      setFeedback(`บันทึกวันเปิดขาย ${newShortLabel} เรียบร้อยแล้ว`);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `dailyQuotas/${newDateKey}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDate = async (dateKey: string) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'dailyQuotas', dateKey));
      setFeedback(`ลบวันขาย ${dateKey} แล้ว`);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `dailyQuotas/${dateKey}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDate = async (q: DailyQuotaRecord) => {
    setBusy(true);
    try {
      await setDoc(doc(db, 'dailyQuotas', q.dateKey), {
        ...q,
        isOpen: !q.isOpen,
        lastOrderId: q.lastOrderId || 'vendor_toggle',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `dailyQuotas/${q.dateKey}`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {feedback && (
        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </p>
      )}

      {/* Section 1: Selling Dates & Delivery Time Per Day */}
      <div className="space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-zinc-900">
            กำหนดวันเปิดขาย เวลาส่ง และโควตารับออเดอร์
          </h3>
          <p className="text-xs text-zinc-500">
            เพิ่มวันขายใหม่ แก้ไขรอบเวลา หรือเปิด-ปิดรับออเดอร์รายวัน
          </p>
        </div>

        <div className="space-y-2.5">
          {quotasList.map((q) => (
            <div
              key={q.dateKey}
              className="p-3.5 rounded-xl border border-zinc-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5">
                <p className="font-semibold text-sm text-zinc-900">
                  {q.fullLabel}{' '}
                  <span className="text-zinc-400 font-mono text-xs">
                    ({q.dateKey})
                  </span>
                </p>
                <p className="text-zinc-600">
                  เวลา: {q.timeWindow} · {q.cutoffLabel} · จองแล้ว{' '}
                  <strong className="tabular-nums">
                    {q.reservedSets}/{q.maxSets} ชุด
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleDate(q)}
                  className={`px-2.5 py-1.5 rounded-lg font-medium border cursor-pointer ${
                    q.isOpen
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                  }`}
                >
                  {q.isOpen ? 'เปิดรับอยู่' : 'ปิดรับแล้ว'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewDateKey(q.dateKey);
                    setNewShortLabel(q.shortLabel);
                    setNewFullLabel(q.fullLabel);
                    setNewCutoffLabel(q.cutoffLabel);
                    setNewTimeWindow(q.timeWindow);
                    setNewMaxSets(String(q.maxSets));
                  }}
                  className="px-2.5 py-1.5 rounded-lg font-medium text-zinc-700 border border-zinc-300 hover:bg-zinc-50 cursor-pointer"
                >
                  แก้ไข
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeleteDate(q.dateKey)}
                  className="px-2.5 py-1.5 rounded-lg font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 cursor-pointer"
                >
                  ลบวันขาย
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddOrUpdateDate}
          className="p-4 rounded-xl border border-zinc-200 bg-neutral-50 space-y-3"
        >
          <p className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
            <CalendarPlus className="w-4 h-4 text-amber-700" />
            <span>เพิ่ม / อัปเดตวันเปิดขาย</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-600">
                เลือกวันที่ (ค.ศ.)
              </label>
              <input
                type="date"
                required
                value={newDateKey}
                onChange={(e) => handleDateInputChange(e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-600">
                รอบเวลาส่งของวันนี้
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={newTimeWindow}
                onChange={(e) => setNewTimeWindow(e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-600">
                โควตาจำกัด (ชุด)
              </label>
              <input
                type="number"
                required
                min={1}
                max={500}
                value={newMaxSets}
                onChange={(e) => setNewMaxSets(e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-600">
                ชื่อวันแบบสั้น
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={newShortLabel}
                onChange={(e) => setNewShortLabel(e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-medium text-zinc-600">
                เวลาปิดรับออเดอร์
              </label>
              <input
                type="text"
                maxLength={100}
                value={newCutoffLabel}
                onChange={(e) => setNewCutoffLabel(e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>บันทึกวันเปิดขายนี้</span>
            </button>
          </div>
        </form>
      </div>

      {/* Section 2: Basic Shop Information */}
      <form
        onSubmit={handleSaveShopSettings}
        className="pt-6 border-t border-zinc-200 space-y-4"
      >
        <div>
          <h3 className="font-display text-base font-bold text-zinc-900">
            ข้อมูลพื้นฐานร้าน เวลาจัดส่ง และค่าส่ง
          </h3>
          <p className="text-xs text-zinc-500">
            ข้อมูลเหล่านี้จะแสดงบนหน้าร้านและในบิลสั่งซื้อของลูกค้า
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">ชื่อร้าน</label>
            <input
              type="text"
              required
              maxLength={120}
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              ชื่อเจ้าของร้าน / ผู้รับสาย
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={form.ownersName}
              onChange={(e) => setForm({ ...form, ownersName: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              เบอร์โทรติดต่อ
            </label>
            <input
              type="text"
              required
              maxLength={30}
              value={form.phoneDisplay}
              onChange={(e) =>
                setForm({ ...form, phoneDisplay: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              ที่อยู่ / พื้นที่จัดส่ง
            </label>
            <input
              type="text"
              required
              maxLength={300}
              value={form.addressText}
              onChange={(e) =>
                setForm({ ...form, addressText: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              รอบเวลาจัดส่งหลัก
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.deliveryTimeWindow}
              onChange={(e) =>
                setForm({ ...form, deliveryTimeWindow: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              เวลาปิดรับออเดอร์
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={form.cutoffText}
              onChange={(e) => setForm({ ...form, cutoffText: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              ยอดขั้นต่ำส่งฟรี (บาท)
            </label>
            <input
              type="number"
              min={0}
              max={5000}
              value={form.freeDeliveryThreshold}
              onChange={(e) =>
                setForm({
                  ...form,
                  freeDeliveryThreshold: parseInt(e.target.value, 10) || 0,
                })
              }
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                ค่าส่งถึงจุด (฿)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                value={form.deliveryFeeStandard}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deliveryFeeStandard: parseInt(e.target.value, 10) || 0,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                ค่านัดรับ (฿)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                value={form.deliveryFeePickup}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deliveryFeePickup: parseInt(e.target.value, 10) || 0,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-700">
            คำบรรยายหน้าร้าน
          </label>
          <textarea
            rows={2}
            maxLength={400}
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="w-28 h-20 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-100 shrink-0">
            <MenuImage src={form.heroImageUrl} alt={form.shopName} />
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-amber-700" />
            <span>เปลี่ยนรูปภาพแบนเนอร์หน้าร้าน</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleHeroUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* Section 3: PromptPay QR & Bank Transfer Settings */}
        <div className="pt-5 border-t border-zinc-200 space-y-4">
          <div>
            <h4 className="font-display text-sm font-bold text-zinc-900">
              ช่องทางรับเงินโอน (PromptPay QR / บัญชีธนาคาร)
            </h4>
            <p className="text-xs text-zinc-500">
              ลูกค้าสามารถสแกน QR นี้เพื่อโอนเงินและแนบสลิปได้ทันทีที่หน้าสั่งซื้อ
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="w-36 bg-white border border-zinc-200 rounded-xl p-1.5 shrink-0">
              <img
                src={resolveAssetUrl(
                  form.promptPayQrUrl || DEFAULT_SHOP_SETTINGS.promptPayQrUrl,
                )}
                alt="QR รับโอนเงินของร้าน"
                referrerPolicy="no-referrer"
                className="w-full h-auto rounded-lg object-contain"
              />
            </div>

            <div className="flex-1 w-full space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    ชื่อบัญชีรับเงิน
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.promptPayAccountName ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, promptPayAccountName: e.target.value })
                    }
                    placeholder="เช่น นาย อัครพล ห่อทรัพย์"
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    ธนาคาร
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={form.promptPayBankName ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, promptPayBankName: e.target.value })
                    }
                    placeholder="เช่น ธนาคารกรุงเทพ (Bangkok Bank)"
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    หมายเลขพร้อมเพย์ (10 หลัก หรือเลข 13 หลัก)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.promptPayNumber ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, promptPayNumber: e.target.value })
                    }
                    placeholder="เช่น 0880786988 หรือ 088-xxx-6988"
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    เลขที่บัญชีเพิ่มเติม (ถ้าต้องการแสดง)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.bankAccountNumber ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, bankAccountNumber: e.target.value })
                    }
                    placeholder="ไม่บังคับ (สำหรับลูกค้าก๊อปปี้เลขบัญชี)"
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-amber-700" />
                  <span>อัปโหลดรูป QR พร้อมเพย์ใหม่</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrUpload}
                    className="hidden"
                  />
                </label>

                <span
                  className={`text-xs font-medium ${
                    resolveDynamicPromptPayPayload(form, 100)
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {resolveDynamicPromptPayPayload(form, 100)
                    ? 'พร้อมสร้าง QR คิดเงินตามยอดบิลอัตโนมัติ'
                    : 'กรุณากรอกเบอร์พร้อมเพย์ 10 หลักเต็มเพื่อสร้าง QR ตามยอดบิล'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>บันทึกข้อมูลร้าน</span>
          </button>
        </div>
      </form>
    </div>
  );
}
