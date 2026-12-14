import { useEffect, useState } from 'react';
import {
  X,
  LogOut,
  Check,
  Clock,
  ChefHat,
  Truck,
  Ban,
  Copy,
  RefreshCw,
  Printer,
  Lock,
  QrCode,
  Banknote,
  Upload,
  CheckCircle2,
  XCircle,
  Eye,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatChatOrderMessage,
  getQuotaDateDisplay,
  normalizeOrderItems,
} from '../data/menuData';
import { compressImageFileToDataUrl } from '../utils/imageCompression';
import { loadGuestOrders, updateGuestOrderSlip } from '../utils/guestOrders';
import {
  OperationType,
  db,
  handleFirestoreError,
  signOutUser,
} from '../firebase';
import type {
  DailyQuotaRecord,
  AccountingPrintPayload,
  MenuItem,
  OrderPaymentStatus,
  OrderRecord,
  OrderStatus,
  ShopSettings,
} from '../types/shop';
import { AccountingDashboardPanel } from './AccountingDashboardPanel';
import {
  MenuManagerPanel,
  ShopAndScheduleManagerPanel,
} from './VendorManagementPanels';
import {
  AdminLockGate,
  OwnerPasswordManager,
  SignedOutAuthPanel,
  UnverifiedEmailBanner,
  type AdminLockConfig,
} from './OwnerAuthPanel';

interface OrdersAndVendorModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  shopSettings: ShopSettings;
  menuItems: MenuItem[];
  quotasList: DailyQuotaRecord[];
  onPrintOrders: (ordersToPrint: OrderRecord[]) => void;
  onPrintAccountingReport: (payload: AccountingPrintPayload) => void;
}

type ModalTab =
  | 'my_orders'
  | 'vendor_orders'
  | 'vendor_accounting'
  | 'vendor_menu'
  | 'vendor_shop'
  | 'vendor_account';

export function OrdersAndVendorModal({
  open,
  onClose,
  user,
  authReady,
  shopSettings,
  menuItems,
  quotasList,
  onPrintOrders,
  onPrintAccountingReport,
}: OrdersAndVendorModalProps) {
  const isAdmin = Boolean(
    user?.emailVerified && user.email === ADMIN_EMAIL,
  );
  const [activeTab, setActiveTab] = useState<ModalTab>('my_orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateFilter, setDateFilter] = useState<'all' | string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lockConfig, setLockConfig] = useState<AdminLockConfig | null>(null);
  const [lockLoading, setLockLoading] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [slipPreviewOrder, setSlipPreviewOrder] = useState<OrderRecord | null>(
    null,
  );
  const [showGuestLoginPanel, setShowGuestLoginPanel] = useState(false);

  useEffect(() => {
    if (isAdmin && open) {
      setActiveTab((prev) =>
        prev.startsWith('vendor_') ? prev : 'vendor_orders',
      );
    } else if (!isAdmin) {
      setActiveTab('my_orders');
    }
  }, [isAdmin, open]);

  useEffect(() => {
    if (!user || !isAdmin) {
      setLockConfig(null);
      setAdminUnlocked(false);
      return;
    }
    if (!open || !authReady) return;
    let active = true;
    setLockLoading(true);
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'adminSecurity', 'lock'));
        if (!active) return;
        setLockConfig(snap.exists() ? (snap.data() as AdminLockConfig) : null);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'adminSecurity/lock');
      } finally {
        if (active) setLockLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open, authReady, isAdmin, user]);

  const loadOrders = async () => {
    if (!authReady) return;
    if (!user || !user.emailVerified) {
      setOrders(loadGuestOrders());
      return;
    }
    setLoading(true);
    try {
      const ordersRef = collection(db, 'orders');
      const q =
        (activeTab === 'vendor_orders' || activeTab === 'vendor_accounting') &&
        isAdmin
          ? query(ordersRef, orderBy('createdAt', 'desc'), limit(300))
          : query(ordersRef, where('ownerUid', '==', user.uid), limit(50));
      const snap = await getDocs(q);
      const rows: OrderRecord[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }))
        .sort((a, b) => {
          const aSec =
            (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const bSec =
            (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return bSec - aSec;
        });
      setOrders(rows);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !authReady) return;
    if (!user || !user.emailVerified) {
      setOrders(loadGuestOrders());
      return;
    }
    setShowGuestLoginPanel(false);
    if (activeTab === 'my_orders') {
      loadOrders();
    } else if (
      (activeTab === 'vendor_orders' || activeTab === 'vendor_accounting') &&
      isAdmin &&
      !lockLoading &&
      (!lockConfig || adminUnlocked)
    ) {
      loadOrders();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    authReady,
    user?.uid,
    activeTab,
    isAdmin,
    lockLoading,
    lockConfig,
    adminUnlocked,
  ]);

  if (!open) return null;

  const filteredOrders = orders.filter((o) =>
    dateFilter === 'all' ? true : o.deliveryDate === dateFilter,
  );

  const activePrepOrders = filteredOrders.filter(
    (o) => o.status !== 'cancelled',
  );

  // Aggregate prep counts dynamically across all item names
  const itemCountsByName: Record<string, number> = {};
  let totalRevenue = 0;
  let totalPackages = 0;
  for (const order of activePrepOrders) {
    totalRevenue += order.grandTotal;
    const lineItems = normalizeOrderItems(order);
    for (const li of lineItems) {
      itemCountsByName[li.name] = (itemCountsByName[li.name] ?? 0) + li.quantity;
      totalPackages += li.quantity;
    }
  }

  const handleStatusChange = async (
    order: OrderRecord,
    nextStatus: OrderStatus,
  ) => {
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id ? { ...item, status: nextStatus } : item,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePaymentStatusChange = async (
    order: OrderRecord,
    nextPaymentStatus: OrderPaymentStatus,
  ) => {
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? { ...item, paymentStatus: nextPaymentStatus }
            : item,
        ),
      );
      setSlipPreviewOrder((prev) =>
        prev && prev.id === order.id
          ? { ...prev, paymentStatus: nextPaymentStatus }
          : prev,
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCustomerUploadSlip = async (
    order: OrderRecord,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyId(order.id);
    try {
      const compressed = await compressImageFileToDataUrl(file, 780, 0.78);
      const transferNote =
        order.transferTimeNote || 'แนบสลิปผ่านหน้ารายการแล้ว';
      await updateDoc(doc(db, 'orders', order.id), {
        paymentMethod: 'promptpay_qr',
        paymentStatus: 'pending_verify',
        paymentSlipUrl: compressed,
        transferTimeNote: transferNote,
        updatedAt: serverTimestamp(),
      });
      if (!user) {
        updateGuestOrderSlip(order.id, compressed, transferNote);
      }
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                paymentMethod: 'promptpay_qr',
                paymentStatus: 'pending_verify',
                paymentSlipUrl: compressed,
                transferTimeNote: transferNote,
              }
            : item,
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncQuotas = async () => {
    if (!isAdmin) return;
    setBusyId('sync-quotas');
    try {
      const allSnap = await getDocs(query(collection(db, 'orders'), limit(200)));
      const counts: Record<string, number> = {};
      let latestId = 'manual_sync';
      allSnap.docs.forEach((d) => {
        const data = d.data() as OrderRecord;
        if (data.status !== 'cancelled') {
          const units =
            data.quotaUnits !== undefined
              ? data.quotaUnits
              : data.normalSets ?? 0;
          counts[data.deliveryDate] = (counts[data.deliveryDate] ?? 0) + units;
          latestId = d.id;
        }
      });

      for (const dateOpt of quotasList) {
        await setDoc(doc(db, 'dailyQuotas', dateOpt.dateKey), {
          dateKey: dateOpt.dateKey,
          shortLabel: dateOpt.shortLabel,
          fullLabel: dateOpt.fullLabel,
          cutoffLabel: dateOpt.cutoffLabel,
          timeWindow: dateOpt.timeWindow || shopSettings.deliveryTimeWindow,
          reservedSets: counts[dateOpt.dateKey] ?? 0,
          maxSets: dateOpt.maxSets,
          isOpen: dateOpt.isOpen,
          lastOrderId: latestId,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'dailyQuotas');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (order: OrderRecord) => {
    const lineItems = normalizeOrderItems(order);
    const dateOption = getQuotaDateDisplay(order.deliveryDate, quotasList);
    const text = formatChatOrderMessage({
      orderCode: order.orderCode,
      shopSettings,
      customerName: order.customerName,
      phone: order.phone,
      dateOption,
      locationNote: order.locationNote,
      note: order.note,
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
    await navigator.clipboard.writeText(text);
    setCopiedId(order.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderStatusIcon = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
        return <Clock className="w-3.5 h-3.5" />;
      case 'confirmed':
        return <Check className="w-3.5 h-3.5" />;
      case 'preparing':
        return <ChefHat className="w-3.5 h-3.5" />;
      case 'delivered':
        return <Truck className="w-3.5 h-3.5" />;
      case 'cancelled':
        return <Ban className="w-3.5 h-3.5" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="ตรวจสอบและจัดการร้านค้า"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div
        className={`relative z-10 w-full ${
          activeTab === 'vendor_accounting' ? 'max-w-6xl' : 'max-w-4xl'
        } max-h-[92vh] bg-white border border-zinc-200 rounded-2xl flex flex-col overflow-hidden transition-[max-width] duration-200`}
      >
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              {isAdmin ? 'ระบบหลังร้านและออเดอร์' : 'ตรวจสอบสถานะออเดอร์'}
            </h2>
            {user && (
              <p className="text-xs text-zinc-500">
                เข้าสู่ระบบในนาม {user.displayName || user.email}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && lockConfig && adminUnlocked && (
              <button
                type="button"
                onClick={() => setAdminUnlocked(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>ล็อกหลังร้าน</span>
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setAdminUnlocked(false);
                  void signOutUser();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-300 rounded-lg hover:bg-zinc-100 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ออกจากระบบ</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!user && (orders.length === 0 || showGuestLoginPanel) ? (
            <div className="space-y-4">
              {orders.length > 0 && (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200">
                  <p className="text-xs text-zinc-600">
                    เข้าสู่ระบบสำหรับเจ้าของร้าน หรือซิงก์ออเดอร์ข้ามเครื่อง
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowGuestLoginPanel(false)}
                    className="text-xs font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                  >
                    ← กลับไปดูบิลที่สั่งบนเครื่องนี้ ({orders.length})
                  </button>
                </div>
              )}
              <SignedOutAuthPanel />
            </div>
          ) : (
            <>
              {!user && orders.length > 0 && (
                <div className="p-3.5 rounded-xl border border-zinc-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-zinc-700">
                    <p className="font-semibold text-zinc-900">
                      ประวัติออเดอร์ที่สั่งจากเครื่องนี้ ({orders.length} รายการ)
                    </p>
                    <p className="text-zinc-500">
                      ลูกค้าสามารถเปิดดูหรือพิมพ์บิลได้ทันทีโดยไม่ต้องล็อกอิน
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGuestLoginPanel(true)}
                    className="px-3 py-1.5 text-xs font-semibold text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 cursor-pointer"
                  >
                    เข้าสู่ระบบร้านค้า / บัญชี Google
                  </button>
                </div>
              )}
              {user && user.email === ADMIN_EMAIL && !user.emailVerified && (
                <UnverifiedEmailBanner
                  user={user}
                  onVerifiedRefresh={async () => {
                    await loadOrders();
                  }}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setActiveTab('my_orders')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      activeTab === 'my_orders'
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    ออเดอร์ของฉัน
                  </button>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vendor_orders')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'vendor_orders'
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        ออเดอร์ & พิมพ์บิล
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vendor_accounting')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'vendor_accounting'
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        บัญชีรายรับ-รายจ่าย
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vendor_menu')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'vendor_menu'
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        จัดการเมนูและราคา
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vendor_shop')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'vendor_shop'
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        วันขาย เวลา และข้อมูลร้าน
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vendor_account')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'vendor_account'
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        รหัสผ่านร้านค้า
                      </button>
                    </>
                  )}
                </div>

                {(activeTab === 'my_orders' ||
                  (activeTab === 'vendor_orders' &&
                    (!lockConfig || adminUnlocked))) && (
                  <button
                    type="button"
                    onClick={loadOrders}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                    />
                    <span>รีเฟรชรายการ</span>
                  </button>
                )}
              </div>

              {activeTab.startsWith('vendor_') && isAdmin && lockLoading ? (
                <p className="text-sm text-zinc-500 py-10 text-center">
                  กำลังตรวจสอบความปลอดภัยหลังร้าน...
                </p>
              ) : activeTab.startsWith('vendor_') &&
                isAdmin &&
                lockConfig &&
                !adminUnlocked ? (
                <AdminLockGate
                  lockConfig={lockConfig}
                  onUnlocked={() => setAdminUnlocked(true)}
                  onResetViaGoogle={async () => {
                    try {
                      await deleteDoc(doc(db, 'adminSecurity', 'lock'));
                      setLockConfig(null);
                      setAdminUnlocked(true);
                    } catch (err) {
                      handleFirestoreError(
                        err,
                        OperationType.DELETE,
                        'adminSecurity/lock',
                      );
                    }
                  }}
                />
              ) : activeTab === 'vendor_accounting' && user && isAdmin ? (
                <AccountingDashboardPanel
                  user={user}
                  shopSettings={shopSettings}
                  orders={orders}
                  quotasList={quotasList}
                  onRefreshAll={loadOrders}
                  onOpenPrintReport={onPrintAccountingReport}
                />
              ) : activeTab === 'vendor_menu' && isAdmin ? (
                <MenuManagerPanel menuItems={menuItems} />
              ) : activeTab === 'vendor_shop' && isAdmin ? (
                <ShopAndScheduleManagerPanel
                  shopSettings={shopSettings}
                  quotasList={quotasList}
                />
              ) : activeTab === 'vendor_account' && user && isAdmin ? (
                <OwnerPasswordManager
                  user={user}
                  lockConfig={lockConfig}
                  onLockConfigUpdated={(next) => {
                    setLockConfig(next);
                    setAdminUnlocked(true);
                  }}
                />
              ) : (
                <>
                  {activeTab === 'vendor_orders' && isAdmin && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setDateFilter('all')}
                            className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                              dateFilter === 'all'
                                ? 'bg-white text-zinc-900 shadow-sm'
                                : 'text-zinc-600'
                            }`}
                          >
                            ทุกวัน
                          </button>
                          {quotasList.map((d) => (
                            <button
                              key={d.dateKey}
                              type="button"
                              onClick={() => setDateFilter(d.dateKey)}
                              className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                                dateFilter === d.dateKey
                                  ? 'bg-white text-zinc-900 shadow-sm'
                                  : 'text-zinc-600'
                              }`}
                            >
                              {d.shortLabel}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {activePrepOrders.length > 0 && (
                            <button
                              type="button"
                              onClick={() => onPrintOrders(activePrepOrders)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span className="tabular-nums">
                                พิมพ์บิลทั้งหมด ({activePrepOrders.length})
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleSyncQuotas}
                            disabled={busyId === 'sync-quotas'}
                            className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                          >
                            {busyId === 'sync-quotas'
                              ? 'กำลังซิงค์...'
                              : 'ซิงค์โควตาหน้าร้าน'}
                          </button>
                        </div>
                      </div>

                      {/* Dynamic Prep Summary */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3.5 rounded-lg border border-zinc-200 bg-neutral-50">
                          <p className="text-xs text-zinc-500">จำนวนออเดอร์</p>
                          <p className="text-lg font-bold text-zinc-900 tabular-nums">
                            {activePrepOrders.length} บิล
                          </p>
                        </div>
                        <div className="p-3.5 rounded-lg border border-zinc-200 bg-neutral-50">
                          <p className="text-xs text-zinc-500">รวมจำนวนทั้งหมด</p>
                          <p className="text-lg font-bold text-zinc-900 tabular-nums">
                            {totalPackages} ชุด
                          </p>
                        </div>
                        <div className="p-3.5 rounded-lg border border-zinc-200 bg-neutral-50 sm:col-span-2">
                          <p className="text-xs text-zinc-500">ยอดรวมสุทธิ</p>
                          <p className="text-lg font-bold text-amber-800 tabular-nums">
                            {totalRevenue} บาท
                          </p>
                        </div>
                      </div>

                      {Object.keys(itemCountsByName).length > 0 && (
                        <div className="p-3.5 rounded-lg border border-zinc-200 bg-white flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-zinc-700">
                          <span className="font-semibold text-zinc-900">
                            สรุปเตรียมของ:
                          </span>
                          {Object.entries(itemCountsByName).map(
                            ([itemName, qty]) => (
                              <span key={itemName} className="tabular-nums">
                                {itemName}: <strong>{qty}</strong> ชุด
                              </span>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Orders List */}
                  {loading ? (
                    <p className="text-sm text-zinc-500 py-8 text-center">
                      กำลังโหลดรายการออเดอร์...
                    </p>
                  ) : filteredOrders.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-8 text-center">
                      ยังไม่มีรายการออเดอร์ในหมวดนี้ครับ
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {filteredOrders.map((order) => {
                        const statusMeta = ORDER_STATUS_META[order.status];
                        const lineItems = normalizeOrderItems(order);
                        const dateInfo = getQuotaDateDisplay(
                          order.deliveryDate,
                          quotasList,
                        );
                        return (
                          <div
                            key={order.id}
                            className="p-4 rounded-xl border border-zinc-200 bg-white space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                                  {order.orderCode}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="text-zinc-300"
                                >
                                  ·
                                </span>
                                <span className="text-zinc-700 font-medium">
                                  {dateInfo.shortLabel}
                                </span>
                              </div>

                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border ${statusMeta.toneClass}`}
                              >
                                {renderStatusIcon(order.status)}
                                <span>{statusMeta.label}</span>
                              </span>
                            </div>

                            <div className="text-sm text-zinc-700 space-y-1">
                              <p>
                                <span className="font-semibold text-zinc-900">
                                  {order.customerName}
                                </span>{' '}
                                <span className="tabular-nums text-zinc-600">
                                  ({order.phone})
                                </span>
                              </p>
                              <p className="text-xs text-zinc-600">
                                {lineItems
                                  .map((li) => `${li.name} ×${li.quantity}`)
                                  .join(' + ')}{' '}
                                · ค่าส่ง {order.deliveryFee} ฿ ·{' '}
                                <strong className="text-zinc-900 tabular-nums">
                                  รวม {order.grandTotal} บาท
                                </strong>
                              </p>
                              <p className="text-xs text-zinc-500">
                                จุดส่ง: {order.locationNote}
                                {order.note ? ` · หมายเหตุ: ${order.note}` : ''}
                              </p>

                              {/* Payment Info & Slip Block */}
                              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="inline-flex items-center gap-1 font-medium text-zinc-800">
                                    {order.paymentMethod === 'promptpay_qr' ? (
                                      <QrCode className="w-3.5 h-3.5 text-amber-700" />
                                    ) : (
                                      <Banknote className="w-3.5 h-3.5 text-zinc-500" />
                                    )}
                                    <span>
                                      {order.paymentMethod === 'promptpay_qr'
                                        ? 'โอน PromptPay QR'
                                        : 'จ่ายเงินสดปลายทาง'}
                                    </span>
                                  </span>
                                  <span className="text-zinc-300">·</span>
                                  <span
                                    className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                                      PAYMENT_STATUS_META[
                                        order.paymentStatus || 'unpaid'
                                      ].toneClass
                                    }`}
                                  >
                                    {
                                      PAYMENT_STATUS_META[
                                        order.paymentStatus || 'unpaid'
                                      ].label
                                    }
                                  </span>
                                  {order.transferTimeNote && (
                                    <span className="text-[11px] text-zinc-500">
                                      ({order.transferTimeNote})
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {order.paymentSlipUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setSlipPreviewOrder(order)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-zinc-800 bg-neutral-100 border border-zinc-300 rounded-md hover:bg-zinc-200 cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>ดูสลิปโอนเงิน</span>
                                    </button>
                                  )}

                                  {activeTab === 'my_orders' &&
                                    order.status !== 'cancelled' &&
                                    order.paymentStatus !== 'paid' &&
                                    (Boolean(user?.emailVerified) ||
                                      (!order.paymentSlipUrl &&
                                        order.status === 'pending' &&
                                        (!order.paymentStatus ||
                                          order.paymentStatus === 'unpaid'))) && (
                                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer">
                                        <Upload className="w-3.5 h-3.5" />
                                        <span>
                                          {order.paymentSlipUrl
                                            ? 'เปลี่ยนรูปสลิป'
                                            : 'แนบสลิปโอนเงิน'}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          onChange={(e) =>
                                            handleCustomerUploadSlip(order, e)
                                          }
                                          className="hidden"
                                        />
                                      </label>
                                    )}

                                  {activeTab === 'vendor_orders' &&
                                    isAdmin &&
                                    order.paymentStatus !== 'paid' &&
                                    order.status !== 'cancelled' && (
                                      <button
                                        type="button"
                                        disabled={busyId === order.id}
                                        onClick={() =>
                                          handlePaymentStatusChange(
                                            order,
                                            'paid',
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>ยืนยันรับเงินแล้ว</span>
                                      </button>
                                    )}

                                  {activeTab === 'vendor_orders' &&
                                    isAdmin &&
                                    order.paymentSlipUrl &&
                                    order.paymentStatus === 'pending_verify' && (
                                      <button
                                        type="button"
                                        disabled={busyId === order.id}
                                        onClick={() =>
                                          handlePaymentStatusChange(
                                            order,
                                            'rejected',
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 cursor-pointer"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>สลิปไม่ถูกต้อง</span>
                                      </button>
                                    )}
                                </div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(order)}
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>
                                    {copiedId === order.id
                                      ? 'คัดลอกแล้ว'
                                      : 'คัดลอกข้อความ'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPrintOrders([order])}
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 hover:text-amber-900 cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  <span>พิมพ์บิล</span>
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {activeTab === 'vendor_orders' && isAdmin ? (
                                  <>
                                    {order.status === 'pending' && (
                                      <button
                                        type="button"
                                        disabled={busyId === order.id}
                                        onClick={() =>
                                          handleStatusChange(order, 'confirmed')
                                        }
                                        className="px-2.5 py-1 text-xs font-medium text-white bg-sky-700 rounded hover:bg-sky-800 cursor-pointer"
                                      >
                                        ยืนยันออเดอร์
                                      </button>
                                    )}
                                    {(order.status === 'pending' ||
                                      order.status === 'confirmed') && (
                                      <button
                                        type="button"
                                        disabled={busyId === order.id}
                                        onClick={() =>
                                          handleStatusChange(order, 'preparing')
                                        }
                                        className="px-2.5 py-1 text-xs font-medium text-white bg-indigo-700 rounded hover:bg-indigo-800 cursor-pointer"
                                      >
                                        กำลังจัดเตรียม
                                      </button>
                                    )}
                                    {order.status !== 'delivered' &&
                                      order.status !== 'cancelled' && (
                                        <button
                                          type="button"
                                          disabled={busyId === order.id}
                                          onClick={() =>
                                            handleStatusChange(
                                              order,
                                              'delivered',
                                            )
                                          }
                                          className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
                                        >
                                          จัดส่งแล้ว
                                        </button>
                                      )}
                                    {order.status !== 'cancelled' &&
                                      order.status !== 'delivered' && (
                                        <button
                                          type="button"
                                          disabled={busyId === order.id}
                                          onClick={() =>
                                            handleStatusChange(
                                              order,
                                              'cancelled',
                                            )
                                          }
                                          className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 rounded hover:bg-zinc-200 cursor-pointer"
                                        >
                                          ยกเลิก
                                        </button>
                                      )}
                                  </>
                                ) : (
                                  order.status === 'pending' &&
                                  (user?.emailVerified ? (
                                    <button
                                      type="button"
                                      disabled={busyId === order.id}
                                      onClick={() =>
                                        handleStatusChange(order, 'cancelled')
                                      }
                                      className="px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer"
                                    >
                                      ยกเลิกออเดอร์
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-zinc-500">
                                      ต้องการแก้ไข/ยกเลิก กรุณาโทรแจ้งทางร้าน
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Full-size Slip Inspection Modal */}
      {slipPreviewOrder && slipPreviewOrder.paymentSlipUrl && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-zinc-950/75"
          role="dialog"
          aria-modal="true"
          aria-label="ตรวจสอบสลิปโอนเงิน"
        >
          <div
            className="fixed inset-0"
            onClick={() => setSlipPreviewOrder(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-bold text-zinc-900">
                  สลิป {slipPreviewOrder.orderCode}
                </p>
                <p className="text-xs text-zinc-500">
                  {slipPreviewOrder.customerName} · ยอด{' '}
                  <strong className="text-zinc-900 tabular-nums">
                    {slipPreviewOrder.grandTotal} บาท
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlipPreviewOrder(null)}
                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-neutral-100 flex justify-center max-h-[65vh] overflow-y-auto">
              <img
                src={slipPreviewOrder.paymentSlipUrl}
                alt={`สลิปโอนเงิน ${slipPreviewOrder.orderCode}`}
                className="max-h-[58vh] w-auto rounded-lg border border-zinc-200 bg-white"
              />
            </div>
            {isAdmin && slipPreviewOrder.status !== 'cancelled' && (
              <div className="p-4 border-t border-zinc-200 flex items-center justify-end gap-2 bg-white">
                {slipPreviewOrder.paymentStatus !== 'rejected' && (
                  <button
                    type="button"
                    disabled={busyId === slipPreviewOrder.id}
                    onClick={() =>
                      handlePaymentStatusChange(slipPreviewOrder, 'rejected')
                    }
                    className="px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
                  >
                    สลิปไม่ถูกต้อง
                  </button>
                )}
                {slipPreviewOrder.paymentStatus !== 'paid' && (
                  <button
                    type="button"
                    disabled={busyId === slipPreviewOrder.id}
                    onClick={() =>
                      handlePaymentStatusChange(slipPreviewOrder, 'paid')
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                  >
                    ยืนยันรับเงินครบแล้ว
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
