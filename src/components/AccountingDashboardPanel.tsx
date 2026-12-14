import { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  ReceiptText,
  Plus,
  Search,
  Printer,
  Pencil,
  Trash2,
  RefreshCw,
  Check,
  X,
  CalendarRange,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  AccountingCategoryStat,
  AccountingDailyPoint,
  AccountingEntry,
  AccountingPrintPayload,
  AccountingType,
  DailyQuotaRecord,
  OrderRecord,
  PaymentMethod,
  ShopSettings,
  UnifiedLedgerRow,
} from '../types/shop';

interface AccountingDashboardPanelProps {
  user: User;
  shopSettings: ShopSettings;
  orders: OrderRecord[];
  quotasList: DailyQuotaRecord[];
  onRefreshAll: () => Promise<void>;
  onOpenPrintReport: (payload: AccountingPrintPayload) => void;
}

type DateRangePreset =
  | 'all'
  | 'today'
  | 'last_7'
  | 'last_30'
  | 'this_month'
  | 'last_month'
  | 'custom';

type OrderRevenueScope = 'non_cancelled' | 'delivered_only' | 'none';
type TypeFilter = 'all' | 'income' | 'expense';

const EXPENSE_CATEGORIES = [
  'วัตถุดิบ (ปลาทู/กะทิ/พริกแกง)',
  'ขาไก่และเครื่องในไก่',
  'เส้นขนมจีนและผักสด',
  'บรรจุภัณฑ์ (ถุง/กล่อง/ช้อน)',
  'ค่าส่งและค่าน้ำมัน',
  'ค่าแก๊ส / น้ำ / ไฟฟ้า',
  'ค่าแรง / จิปาถะ',
  'รายจ่ายอื่นๆ',
];

const INCOME_CATEGORIES = [
  'ขายอาหารหน้าร้าน',
  'ขายเพิ่มเติม / เหมาหม้อ',
  'ค่ามัดจำ / โอนล่วงหน้า',
  'รายรับอื่นๆ',
];

const QUICK_TEMPLATES: {
  label: string;
  type: AccountingType;
  category: string;
  title: string;
}[] = [
  {
    label: '+ ปลาทู/กะทิ/พริกแกง',
    type: 'expense',
    category: 'วัตถุดิบ (ปลาทู/กะทิ/พริกแกง)',
    title: 'ซื้อปลาทู กะทิสด และพริกแกง',
  },
  {
    label: '+ ขาไก่/เครื่องใน',
    type: 'expense',
    category: 'ขาไก่และเครื่องในไก่',
    title: 'ซื้อขาไก่และเครื่องในไก่',
  },
  {
    label: '+ เส้นขนมจีน/ผักสด',
    type: 'expense',
    category: 'เส้นขนมจีนและผักสด',
    title: 'ซื้อเส้นขนมจีนและผักสดครบชุด',
  },
  {
    label: '+ ถุง/กล่องแพ็ก',
    type: 'expense',
    category: 'บรรจุภัณฑ์ (ถุง/กล่อง/ช้อน)',
    title: 'ซื้อถุงแกง กล่อง และยางรัด',
  },
  {
    label: '+ ค่าน้ำมัน/แก๊ส',
    type: 'expense',
    category: 'ค่าส่งและค่าน้ำมัน',
    title: 'เติมน้ำมันส่งของ / ค่าแก๊ส',
  },
  {
    label: '+ ขายหน้าร้าน',
    type: 'income',
    category: 'ขายอาหารหน้าร้าน',
    title: 'ยอดขายหน้าร้านเพิ่มเติม',
  },
];

const THAI_MONTHS_SHORT = [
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

function getLocalDateIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatThaiShortDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const yearBe = Number(parts[0]) + 543;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  return `${day} ${THAI_MONTHS_SHORT[monthIdx] || parts[1]} ${String(yearBe).slice(-2)}`;
}

function formatPaymentMethodThai(
  method: PaymentMethod | 'order_auto',
): string {
  switch (method) {
    case 'cash':
      return 'เงินสด';
    case 'transfer':
      return 'โอนเงิน';
    case 'other':
      return 'อื่นๆ';
    case 'order_auto':
      return 'ออเดอร์ระบบ';
  }
}

export function AccountingDashboardPanel({
  user,
  orders,
  onRefreshAll,
  onOpenPrintReport,
}: AccountingDashboardPanelProps) {
  const [entries, setEntries] = useState<AccountingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Dashboard filters
  const [rangePreset, setRangePreset] = useState<DateRangePreset>('all');
  const [customStart, setCustomStart] = useState(getLocalDateIso(-7));
  const [customEnd, setCustomEnd] = useState(getLocalDateIso(0));
  const [orderScope, setOrderScope] =
    useState<OrderRevenueScope>('non_cancelled');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Form state (create / edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(getLocalDateIso(0));
  const [entryType, setEntryType] = useState<AccountingType>('expense');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'accountingEntries'),
        orderBy('entryDate', 'desc'),
        limit(500),
      );
      const snap = await getDocs(q);
      const rows: AccountingEntry[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AccountingEntry, 'id'>),
      }));
      setEntries(rows);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'accountingEntries');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEntries();
  }, []);

  // Compute effective date bounds for selected preset
  const dateBounds = useMemo(() => {
    const today = getLocalDateIso(0);
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;

    switch (rangePreset) {
      case 'today':
        return { start: today, end: today, label: `วันนี้ (${formatThaiShortDate(today)})` };
      case 'last_7': {
        const s = getLocalDateIso(-6);
        return {
          start: s,
          end: today,
          label: `7 วันล่าสุด (${formatThaiShortDate(s)} – ${formatThaiShortDate(today)})`,
        };
      }
      case 'last_30': {
        const s = getLocalDateIso(-29);
        return {
          start: s,
          end: today,
          label: `30 วันล่าสุด (${formatThaiShortDate(s)} – ${formatThaiShortDate(today)})`,
        };
      }
      case 'this_month': {
        const s = `${curYear}-${String(curMonth).padStart(2, '0')}-01`;
        const lastDay = new Date(curYear, curMonth, 0).getDate();
        const e = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        return {
          start: s,
          end: e,
          label: `เดือนนี้ (${THAI_MONTHS_SHORT[curMonth - 1]} ${curYear + 543})`,
        };
      }
      case 'last_month': {
        const prevDate = new Date(curYear, curMonth - 2, 1);
        const py = prevDate.getFullYear();
        const pm = prevDate.getMonth() + 1;
        const s = `${py}-${String(pm).padStart(2, '0')}-01`;
        const lastDay = new Date(py, pm, 0).getDate();
        const e = `${py}-${String(pm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        return {
          start: s,
          end: e,
          label: `เดือนก่อน (${THAI_MONTHS_SHORT[pm - 1]} ${py + 543})`,
        };
      }
      case 'custom': {
        const s = customStart || '2020-01-01';
        const e = customEnd || '2099-12-31';
        const orderedStart = s <= e ? s : e;
        const orderedEnd = s <= e ? e : s;
        return {
          start: orderedStart,
          end: orderedEnd,
          label: `${formatThaiShortDate(orderedStart)} – ${formatThaiShortDate(orderedEnd)}`,
        };
      }
      case 'all':
      default:
        return { start: '2000-01-01', end: '2099-12-31', label: 'ทั้งหมด (ย้อนหลังทั้งหมด)' };
    }
  }, [rangePreset, customStart, customEnd]);

  // Combine order income + manual accounting entries, filter by date & search/category
  const analytics = useMemo(() => {
    const orderRows: UnifiedLedgerRow[] = [];
    if (orderScope !== 'none') {
      for (const order of orders) {
        if (orderScope === 'non_cancelled' && order.status === 'cancelled') {
          continue;
        }
        if (orderScope === 'delivered_only' && order.status !== 'delivered') {
          continue;
        }
        if (
          order.deliveryDate < dateBounds.start ||
          order.deliveryDate > dateBounds.end
        ) {
          continue;
        }
        orderRows.push({
          rowKey: `order_${order.id}`,
          entryDate: order.deliveryDate,
          type: 'income',
          category: 'ยอดขายจากออเดอร์',
          title: `ออเดอร์ #${order.orderCode} · ${order.customerName} (${order.totalItems} ชุด)`,
          amount: order.grandTotal,
          paymentMethod:
            order.paymentMethod === 'promptpay_qr' ? 'transfer' : 'cash',
          source: 'order_auto',
          sourceOrder: order,
          note: `${
            order.paymentMethod === 'promptpay_qr'
              ? 'โอน PromptPay'
              : 'เงินสดปลายทาง'
          } · ${order.deliveryFee > 0 ? `รวมค่าส่ง ${order.deliveryFee} ฿` : 'ส่งฟรี'}`,
          runningBalance: 0,
        });
      }
    }

    const manualRows: UnifiedLedgerRow[] = entries
      .filter(
        (e) => e.entryDate >= dateBounds.start && e.entryDate <= dateBounds.end,
      )
      .map((entry) => ({
        rowKey: `manual_${entry.id}`,
        entryDate: entry.entryDate,
        type: entry.type,
        category: entry.category,
        title: entry.title,
        amount: entry.amount,
        paymentMethod: entry.paymentMethod,
        source: 'manual',
        manualEntry: entry,
        note: entry.note,
        runningBalance: 0,
      }));

    const allInPeriod = [...orderRows, ...manualRows];

    // Collect distinct categories available in the current period
    const availableCategories = Array.from(
      new Set(allInPeriod.map((r) => r.category)),
    ).sort((a, b) => a.localeCompare(b, 'th'));

    // Apply type, category, search filters
    const q = searchTerm.trim().toLowerCase();
    const filtered = allInPeriod.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${r.title} ${r.category} ${r.note} ${r.entryDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Sort chronologically ascending to calculate accurate running balance
    const chronological = [...filtered].sort((a, b) => {
      if (a.entryDate !== b.entryDate) {
        return a.entryDate.localeCompare(b.entryDate);
      }
      if (a.type !== b.type) return a.type === 'income' ? -1 : 1;
      return a.rowKey.localeCompare(b.rowKey);
    });

    let running = 0;
    let totalIncome = 0;
    let orderIncome = 0;
    let manualIncome = 0;
    let totalExpense = 0;
    let countedOrderCount = 0;
    let expenseCount = 0;

    const incomeCatMap: Record<string, { amount: number; count: number }> = {};
    const expenseCatMap: Record<string, { amount: number; count: number }> = {};
    const dailyMap: Record<string, { income: number; expense: number }> = {};

    for (const row of chronological) {
      if (row.type === 'income') {
        running += row.amount;
        totalIncome += row.amount;
        if (row.source === 'order_auto') {
          orderIncome += row.amount;
          countedOrderCount += 1;
        } else {
          manualIncome += row.amount;
        }
        const curCat = incomeCatMap[row.category] ?? { amount: 0, count: 0 };
        incomeCatMap[row.category] = {
          amount: curCat.amount + row.amount,
          count: curCat.count + 1,
        };
        const curDay = dailyMap[row.entryDate] ?? { income: 0, expense: 0 };
        dailyMap[row.entryDate] = {
          income: curDay.income + row.amount,
          expense: curDay.expense,
        };
      } else {
        running -= row.amount;
        totalExpense += row.amount;
        expenseCount += 1;
        const curCat = expenseCatMap[row.category] ?? { amount: 0, count: 0 };
        expenseCatMap[row.category] = {
          amount: curCat.amount + row.amount,
          count: curCat.count + 1,
        };
        const curDay = dailyMap[row.entryDate] ?? { income: 0, expense: 0 };
        dailyMap[row.entryDate] = {
          income: curDay.income,
          expense: curDay.expense + row.amount,
        };
      }
      row.runningBalance = running;
    }

    const netProfit = totalIncome - totalExpense;
    const profitMarginPct =
      totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;

    const buildCatStats = (
      map: Record<string, { amount: number; count: number }>,
      denom: number,
    ): AccountingCategoryStat[] =>
      Object.entries(map)
        .map(([cat, info]) => ({
          category: cat,
          amount: info.amount,
          count: info.count,
          pct: denom > 0 ? (info.amount / denom) * 100 : 0,
        }))
        .sort((a, b) => b.amount - a.amount);

    const incomeCategories = buildCatStats(incomeCatMap, totalIncome);
    const expenseCategories = buildCatStats(expenseCatMap, totalExpense);

    const dailySeries: AccountingDailyPoint[] = Object.keys(dailyMap)
      .sort((a, b) => a.localeCompare(b))
      .map((dateKey) => ({
        dateKey,
        label: formatThaiShortDate(dateKey),
        income: dailyMap[dateKey].income,
        expense: dailyMap[dateKey].expense,
        net: dailyMap[dateKey].income - dailyMap[dateKey].expense,
      }));

    // For table display: newest first, while keeping runningBalance accurate
    const displayRowsNewestFirst = [...chronological].reverse();

    const orderScopeLabel =
      orderScope === 'non_cancelled'
        ? 'รวมยอดขายจากออเดอร์ (ไม่รวมที่ยกเลิก)'
        : orderScope === 'delivered_only'
          ? 'รวมเฉพาะออเดอร์ที่จัดส่งแล้ว'
          : 'เฉพาะรายการที่บันทึกเอง';

    return {
      chronologicalRows: chronological,
      displayRowsNewestFirst,
      availableCategories,
      totalIncome,
      orderIncome,
      manualIncome,
      totalExpense,
      netProfit,
      profitMarginPct,
      countedOrderCount,
      expenseCount,
      incomeCategories,
      expenseCategories,
      dailySeries,
      orderScopeLabel,
    };
  }, [
    orders,
    entries,
    orderScope,
    dateBounds,
    typeFilter,
    categoryFilter,
    searchTerm,
  ]);

  const openCreateForm = (preset?: (typeof QUICK_TEMPLATES)[number]) => {
    setEditingEntryId(null);
    setEntryDate(getLocalDateIso(0));
    if (preset) {
      setEntryType(preset.type);
      setCategory(preset.category);
      setTitle(preset.title);
    } else {
      setEntryType('expense');
      setCategory(EXPENSE_CATEGORIES[0]);
      setTitle('');
    }
    setAmountInput('');
    setPaymentMethod('cash');
    setNote('');
    setFormOpen(true);
  };

  const openEditForm = (entry: AccountingEntry) => {
    setEditingEntryId(entry.id);
    setEntryDate(entry.entryDate);
    setEntryType(entry.type);
    setCategory(entry.category);
    setTitle(entry.title);
    setAmountInput(String(entry.amount));
    setPaymentMethod(entry.paymentMethod);
    setNote(entry.note || '');
    setFormOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedAmount = Math.round(Number(amountInput));
    if (!title.trim()) {
      setFeedback('กรุณากรอกชื่อรายการรายรับ-รายจ่ายครับ');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1) {
      setFeedback('กรุณาระบุจำนวนเงินอย่างน้อย 1 บาทครับ');
      return;
    }
    if (!/^20[2-9][0-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(entryDate)) {
      setFeedback('รูปแบบวันที่ไม่ถูกต้องครับ');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        entryDate,
        type: entryType,
        category: category.trim().slice(0, 60),
        title: title.trim().slice(0, 140),
        amount: Math.min(1000000, parsedAmount),
        paymentMethod,
        sourceOrderId: '',
        note: note.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      };

      if (editingEntryId) {
        await updateDoc(
          doc(db, 'accountingEntries', editingEntryId),
          payload,
        );
        setFeedback('อัปเดตรายการบัญชีเรียบร้อยแล้ว');
      } else {
        await addDoc(collection(db, 'accountingEntries'), {
          ...payload,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
        });
        setFeedback('บันทึกรายการบัญชีเรียบร้อยแล้ว');
      }
      setFormOpen(false);
      setEditingEntryId(null);
      await loadEntries();
    } catch (error) {
      handleFirestoreError(
        error,
        editingEntryId ? OperationType.UPDATE : OperationType.CREATE,
        editingEntryId
          ? `accountingEntries/${editingEntryId}`
          : 'accountingEntries',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'accountingEntries', entryId));
      setEntries((prev) => prev.filter((item) => item.id !== entryId));
      setConfirmDeleteId(null);
      setFeedback('ลบรายการออกจากสมุดบัญชีแล้ว');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `accountingEntries/${entryId}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePrintDashboard = () => {
    onOpenPrintReport({
      periodLabel: dateBounds.label,
      orderScopeLabel: analytics.orderScopeLabel,
      totalIncome: analytics.totalIncome,
      orderIncome: analytics.orderIncome,
      manualIncome: analytics.manualIncome,
      totalExpense: analytics.totalExpense,
      netProfit: analytics.netProfit,
      profitMarginPct: analytics.profitMarginPct,
      countedOrderCount: analytics.countedOrderCount,
      expenseCount: analytics.expenseCount,
      incomeCategories: analytics.incomeCategories,
      expenseCategories: analytics.expenseCategories,
      dailySeries: analytics.dailySeries,
      ledgerRows: analytics.chronologicalRows,
    });
  };

  const maxDailyChartValue = Math.max(
    1,
    ...analytics.dailySeries.map((d) => Math.max(d.income, d.expense)),
  );

  const chartDays = analytics.dailySeries.slice(-14);

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base sm:text-lg font-bold text-zinc-900">
            แดชบอร์ดบัญชีรายรับ-รายจ่ายร้าน
          </h3>
          <p className="text-xs text-zinc-500">
            รวมยอดขายจากออเดอร์ในระบบพร้อมบันทึกต้นทุนวัตถุดิบและดูย้อนหลังได้ทุกช่วงเวลา
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateForm()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>บันทึกรายรับ/รายจ่าย</span>
          </button>
          <button
            type="button"
            onClick={handlePrintDashboard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>พิมพ์ / ส่งออกหลายรูปแบบ</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await Promise.all([loadEntries(), onRefreshAll()]);
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Quick Expense & Income Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-zinc-500 mr-1">
          บันทึกด่วน:
        </span>
        {QUICK_TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            onClick={() => openCreateForm(tpl)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              tpl.type === 'expense'
                ? 'text-rose-800 bg-rose-50/60 border-rose-200 hover:bg-rose-100'
                : 'text-emerald-800 bg-emerald-50/60 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            {tpl.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create / Edit Entry Form */}
      {formOpen && (
        <form
          onSubmit={handleSaveEntry}
          className="p-5 rounded-xl border border-zinc-300 bg-neutral-50 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-bold text-zinc-900">
              {editingEntryId
                ? 'แก้ไขรายการรายรับ-รายจ่าย'
                : 'บันทึกรายการรายรับ-รายจ่ายใหม่'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingEntryId(null);
              }}
              className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                ประเภท
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-white border border-zinc-300 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setEntryType('expense');
                    if (!EXPENSE_CATEGORIES.includes(category)) {
                      setCategory(EXPENSE_CATEGORIES[0]);
                    }
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    entryType === 'expense'
                      ? 'bg-rose-600 text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  รายจ่าย
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntryType('income');
                    if (!INCOME_CATEGORIES.includes(category)) {
                      setCategory(INCOME_CATEGORIES[0]);
                    }
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    entryType === 'income'
                      ? 'bg-emerald-600 text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  รายรับเพิ่ม
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                วันที่ทำรายการ (ย้อนหลังได้)
              </label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                หมวดหมู่
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
              >
                {(entryType === 'expense'
                  ? EXPENSE_CATEGORIES
                  : INCOME_CATEGORIES
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                จำนวนเงิน (บาท)
              </label>
              <input
                type="number"
                required
                min={1}
                max={1000000}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="เช่น 350"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700">
                ชื่อรายการ / รายละเอียด
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น ซื้อปลาทูสด 5 กิโล ตลาดสดสุรินทร์"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">
                ช่องทางชำระเงิน
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
              >
                <option value="cash">เงินสด</option>
                <option value="transfer">โอนเงิน / QR</option>
                <option value="other">อื่นๆ</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-zinc-700">
              หมายเหตุเพิ่มเติม (ถ้ามี)
            </label>
            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น ร้านป้าสมศรี หรือ เก็บบิลไว้แล้ว"
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingEntryId(null);
              }}
              className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
            >
              {busy
                ? 'กำลังบันทึก...'
                : editingEntryId
                  ? 'บันทึกการแก้ไข'
                  : 'บันทึกรายการ'}
            </button>
          </div>
        </form>
      )}

      {/* Historical Time Range & Scope Filters */}
      <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['today', 'วันนี้'],
                ['last_7', '7 วันล่าสุด'],
                ['last_30', '30 วันล่าสุด'],
                ['this_month', 'เดือนนี้'],
                ['last_month', 'เดือนก่อน'],
                ['custom', 'กำหนดวันที่เอง'],
              ] as [DateRangePreset, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRangePreset(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  rangePreset === key
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-zinc-500 whitespace-nowrap">
              นับยอดออเดอร์:
            </span>
            <select
              value={orderScope}
              onChange={(e) =>
                setOrderScope(e.target.value as OrderRevenueScope)
              }
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-zinc-300 rounded-lg"
            >
              <option value="non_cancelled">
                ทุกออเดอร์ (ที่ไม่ยกเลิก)
              </option>
              <option value="delivered_only">เฉพาะออเดอร์ที่จัดส่งแล้ว</option>
              <option value="none">ไม่รวมออเดอร์อัตโนมัติ</option>
            </select>
          </div>
        </div>

        {rangePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-zinc-100 text-xs">
            <span className="inline-flex items-center gap-1.5 text-zinc-600 font-medium">
              <CalendarRange className="w-3.5 h-3.5" />
              <span>เลือกช่วงวันที่ย้อนหลัง:</span>
            </span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg tabular-nums"
            />
            <span className="text-zinc-400">ถึง</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg tabular-nums"
            />
          </div>
        )}
      </div>

      {/* 4 KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>รายรับรวม</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-xl font-bold text-emerald-700 tabular-nums">
            +{analytics.totalIncome.toLocaleString('th-TH')} ฿
          </p>
          <p className="text-[11px] text-zinc-500 tabular-nums">
            ออเดอร์ {analytics.orderIncome.toLocaleString('th-TH')} ฿ · เพิ่มเติม{' '}
            {analytics.manualIncome.toLocaleString('th-TH')} ฿
          </p>
        </div>

        <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>รายจ่ายรวม</span>
            <TrendingDown className="w-4 h-4 text-rose-700" />
          </div>
          <p className="text-xl font-bold text-rose-700 tabular-nums">
            -{analytics.totalExpense.toLocaleString('th-TH')} ฿
          </p>
          <p className="text-[11px] text-zinc-500 tabular-nums">
            บันทึกต้นทุน {analytics.expenseCount} รายการ
          </p>
        </div>

        <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>กำไรสุทธิ</span>
            <Wallet
              className={`w-4 h-4 ${
                analytics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            />
          </div>
          <p
            className={`text-xl font-bold tabular-nums ${
              analytics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {analytics.netProfit >= 0 ? '+' : ''}
            {analytics.netProfit.toLocaleString('th-TH')} ฿
          </p>
          <p className="text-[11px] text-zinc-500 tabular-nums">
            อัตรากำไรสุทธิ {analytics.profitMarginPct.toFixed(1)}%
          </p>
        </div>

        <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>ออเดอร์ที่นับรายได้</span>
            <ReceiptText className="w-4 h-4 text-amber-700" />
          </div>
          <p className="text-xl font-bold text-zinc-900 tabular-nums">
            {analytics.countedOrderCount} บิล
          </p>
          <p className="text-[11px] text-zinc-500 tabular-nums">
            เฉลี่ยต่อบิล{' '}
            {analytics.countedOrderCount > 0
              ? Math.round(
                  analytics.orderIncome / analytics.countedOrderCount,
                ).toLocaleString('th-TH')
              : 0}{' '}
            บาท
          </p>
        </div>
      </div>

      {/* Analytics Visuals: Daily Comparison Bar Chart + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Daily Cashflow Bar Chart */}
        <div className="lg:col-span-3 p-4 rounded-xl border border-zinc-200 bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-sm font-bold text-zinc-900">
                กราฟรายรับ vs รายจ่ายรายวัน
              </h4>
              <p className="text-[11px] text-zinc-500">
                ช่วง {dateBounds.label}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
                รายรับ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />
                รายจ่าย
              </span>
            </div>
          </div>

          {chartDays.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-lg">
              ยังไม่มีข้อมูลรายรับ-รายจ่ายในช่วงเวลาที่เลือก
            </div>
          ) : (
            <div className="space-y-2">
              <div className="h-44 flex items-end gap-2 sm:gap-3 pt-4 pb-1 border-b border-zinc-200 overflow-x-auto">
                {chartDays.map((day) => {
                  const incHeightPct = Math.round(
                    (day.income / maxDailyChartValue) * 100,
                  );
                  const expHeightPct = Math.round(
                    (day.expense / maxDailyChartValue) * 100,
                  );
                  return (
                    <div
                      key={day.dateKey}
                      className="flex-1 min-w-[46px] h-full flex flex-col justify-end items-center gap-1.5 group"
                      title={`${day.label}: รับ +${day.income.toLocaleString('th-TH')} ฿ / จ่าย -${day.expense.toLocaleString('th-TH')} ฿ (สุทธิ ${day.net >= 0 ? '+' : ''}${day.net.toLocaleString('th-TH')} ฿)`}
                    >
                      <div className="w-full h-[126px] flex items-end justify-center gap-1">
                        <div
                          className="w-3 sm:w-4 bg-emerald-600 rounded-t transition-opacity group-hover:opacity-85"
                          style={{
                            height:
                              day.income > 0
                                ? `${Math.max(6, incHeightPct)}%`
                                : '2px',
                            opacity: day.income > 0 ? 1 : 0.15,
                          }}
                        />
                        <div
                          className="w-3 sm:w-4 bg-rose-500 rounded-t transition-opacity group-hover:opacity-85"
                          style={{
                            height:
                              day.expense > 0
                                ? `${Math.max(6, expHeightPct)}%`
                                : '2px',
                            opacity: day.expense > 0 ? 1 : 0.15,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-zinc-600 whitespace-nowrap tabular-nums">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500">
                {chartDays.slice(-4).map((d) => (
                  <span key={d.dateKey} className="tabular-nums">
                    {d.label}: สุทธิ{' '}
                    <strong
                      className={
                        d.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }
                    >
                      {d.net >= 0 ? '+' : ''}
                      {d.net.toLocaleString('th-TH')} ฿
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Category Proportions */}
        <div className="lg:col-span-2 p-4 rounded-xl border border-zinc-200 bg-white space-y-4">
          <h4 className="font-display text-sm font-bold text-zinc-900">
            โครงสร้างรายรับ & รายจ่ายตามหมวด
          </h4>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-zinc-500">
                สัดส่วนรายจ่าย ({analytics.expenseCategories.length} หมวด)
              </p>
              {analytics.expenseCategories.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  ยังไม่มีรายจ่ายในช่วงเวลานี้
                </p>
              ) : (
                analytics.expenseCategories.slice(0, 4).map((cat) => (
                  <div key={cat.category} className="space-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="truncate text-zinc-700">
                        {cat.category}
                      </span>
                      <span className="font-semibold tabular-nums text-rose-700 shrink-0">
                        {cat.amount.toLocaleString('th-TH')} ฿ ({cat.pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-500"
                        style={{ width: `${Math.min(100, cat.pct)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-zinc-100 space-y-1.5">
              <p className="text-[11px] font-semibold text-zinc-500">
                สัดส่วนรายรับ ({analytics.incomeCategories.length} หมวด)
              </p>
              {analytics.incomeCategories.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  ยังไม่มีรายรับในช่วงเวลานี้
                </p>
              ) : (
                analytics.incomeCategories.slice(0, 3).map((cat) => (
                  <div key={cat.category} className="space-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="truncate text-zinc-700">
                        {cat.category}
                      </span>
                      <span className="font-semibold tabular-nums text-emerald-700 shrink-0">
                        {cat.amount.toLocaleString('th-TH')} ฿ ({cat.pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600"
                        style={{ width: `${Math.min(100, cat.pct)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Ledger Filter Bar & Historical Table */}
      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
              {(
                [
                  ['all', 'ทั้งหมด'],
                  ['income', 'รายรับ'],
                  ['expense', 'รายจ่าย'],
                ] as [TypeFilter, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTypeFilter(k)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    typeFilter === k
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
            >
              <option value="all">ทุกหมวดหมู่</option>
              {analytics.availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหารายการ / ชื่อลูกค้า / ออเดอร์..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-neutral-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                  วันที่
                </th>
                <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                  หมวดหมู่
                </th>
                <th className="py-2.5 px-3 text-left font-semibold">
                  รายการ / ช่องทาง
                </th>
                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                  รายรับ (฿)
                </th>
                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                  รายจ่าย (฿)
                </th>
                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                  สะสม (฿)
                </th>
                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                  จัดการ
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-500">
                    กำลังโหลดข้อมูลบัญชีร้าน...
                  </td>
                </tr>
              ) : analytics.displayRowsNewestFirst.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center space-y-2">
                    <p className="text-sm text-zinc-500">
                      ยังไม่มีรายการรายรับ-รายจ่ายในช่วงเวลาที่เลือก
                    </p>
                    <button
                      type="button"
                      onClick={() => openCreateForm()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>บันทึกรายการแรก</span>
                    </button>
                  </td>
                </tr>
              ) : (
                analytics.displayRowsNewestFirst.map((row) => (
                  <tr
                    key={row.rowKey}
                    className="hover:bg-neutral-50/80 transition-colors"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap text-zinc-700 tabular-nums align-top">
                      {formatThaiShortDate(row.entryDate)}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 align-top">
                      {row.category}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <p className="font-medium text-zinc-900">{row.title}</p>
                      <p className="text-[11px] text-zinc-500">
                        {formatPaymentMethodThai(row.paymentMethod)}
                        {row.note ? ` · ${row.note}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap align-top">
                      {row.type === 'income'
                        ? `+${row.amount.toLocaleString('th-TH')}`
                        : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-rose-700 tabular-nums whitespace-nowrap align-top">
                      {row.type === 'expense'
                        ? `-${row.amount.toLocaleString('th-TH')}`
                        : '-'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold tabular-nums whitespace-nowrap align-top ${
                        row.runningBalance >= 0
                          ? 'text-zinc-900'
                          : 'text-rose-700'
                      }`}
                    >
                      {row.runningBalance.toLocaleString('th-TH')}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap align-top">
                      {row.source === 'manual' && row.manualEntry ? (
                        confirmDeleteId === row.manualEntry.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleDeleteEntry(row.manualEntry!.id)
                              }
                              aria-label="ยืนยันลบ"
                              className="p-1 text-white bg-rose-600 rounded hover:bg-rose-700 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label="ยกเลิกลบ"
                              className="p-1 text-zinc-600 bg-zinc-100 rounded hover:bg-zinc-200 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditForm(row.manualEntry!)}
                              aria-label="แก้ไขรายการ"
                              className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId(row.manualEntry!.id)
                              }
                              aria-label="ลบรายการ"
                              className="p-1 text-zinc-400 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )
                      ) : (
                        <span className="text-[11px] text-zinc-400">
                          ซิงค์อัตโนมัติ
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
