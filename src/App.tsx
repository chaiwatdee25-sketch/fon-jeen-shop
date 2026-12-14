import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_MENU_ITEMS,
  DEFAULT_SELLING_DATES,
  DEFAULT_SHOP_SETTINGS,
  calculatePricing,
  getQuotaDateDisplay,
  sanitizePhoneForTel,
} from './data/menuData';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase';
import {
  getOrCreateGuestOwnerId,
  saveGuestOrder,
  updateGuestOrderSlip,
} from './utils/guestOrders';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { MenuSection } from './components/MenuSection';
import { ScheduleAndOrderSection } from './components/ScheduleAndOrderSection';
import { CartDrawer } from './components/CartDrawer';
import { OrdersAndVendorModal } from './components/OrdersAndVendorModal';
import { PrintableBillModal } from './components/PrintableBillModal';
import { PrintableAccountingModal } from './components/PrintableAccountingModal';
import type {
  AccountingPrintPayload,
  CartMap,
  DailyQuotaRecord,
  DeliveryDateKey,
  MenuItem,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderRecord,
  ShopSettings,
} from './types/shop';

function StorefrontApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [shopSettings, setShopSettings] = useState<ShopSettings>(
    DEFAULT_SHOP_SETTINGS,
  );
  const [menuItems, setMenuItems] = useState<MenuItem[]>(DEFAULT_MENU_ITEMS);
  const [quotasList, setQuotasList] = useState<DailyQuotaRecord[]>(
    DEFAULT_SELLING_DATES,
  );
  const [quotaDocsExist, setQuotaDocsExist] = useState<Record<string, boolean>>(
    {},
  );

  const [cart, setCart] = useState<CartMap>({ normalSets: 1 });
  const [selectedDate, setSelectedDate] = useState<DeliveryDateKey>(
    DEFAULT_SELLING_DATES[0].dateKey,
  );
  const [underThresholdMethod, setUnderThresholdMethod] = useState<
    'delivery_standard' | 'pickup'
  >('delivery_standard');

  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [ordersToPrint, setOrdersToPrint] = useState<OrderRecord[]>([]);
  const [accountingPrintPayload, setAccountingPrintPayload] =
    useState<AccountingPrintPayload | null>(null);
  const [lastSubmittedOrder, setLastSubmittedOrder] =
    useState<OrderRecord | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Subscribe to dynamic shop settings
  useEffect(() => {
    const ref = doc(db, 'shopSettings', 'main');
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setShopSettings(snap.data() as ShopSettings);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'shopSettings/main');
      },
    );
    return unsubscribe;
  }, []);

  // Subscribe to dynamic menu items
  useEffect(() => {
    const q = query(collection(db, 'menuItems'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setMenuItems(DEFAULT_MENU_ITEMS);
          return;
        }
        const items: MenuItem[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MenuItem, 'id'>),
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder);
        setMenuItems(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'menuItems');
      },
    );
    return unsubscribe;
  }, []);

  // Subscribe to dynamic selling dates & daily quotas
  useEffect(() => {
    const quotasQuery = query(collection(db, 'dailyQuotas'), limit(30));
    const unsubscribe = onSnapshot(
      quotasQuery,
      (snapshot) => {
        if (snapshot.empty) {
          setQuotasList(DEFAULT_SELLING_DATES);
          setQuotaDocsExist({});
          return;
        }
        const existsMap: Record<string, boolean> = {};
        const list: DailyQuotaRecord[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data() as DailyQuotaRecord;
            existsMap[docSnap.id] = true;
            return {
              ...data,
              dateKey: docSnap.id,
            };
          })
          .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
        setQuotasList(list);
        setQuotaDocsExist(existsMap);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'dailyQuotas');
      },
    );
    return unsubscribe;
  }, []);

  // Keep selectedDate valid when selling dates change
  useEffect(() => {
    if (
      quotasList.length > 0 &&
      !quotasList.some((q) => q.dateKey === selectedDate)
    ) {
      setSelectedDate(quotasList[0].dateKey);
    }
  }, [quotasList, selectedDate]);

  const pricing = useMemo(
    () =>
      calculatePricing(menuItems, cart, shopSettings, underThresholdMethod),
    [menuItems, cart, shopSettings, underThresholdMethod],
  );

  const handleUpdateItem = (id: string, delta: number) => {
    setLastSubmittedOrder(null);
    setCart((prev) => ({
      ...prev,
      [id]: Math.min(30, Math.max(0, (prev[id] ?? 0) + delta)),
    }));
  };

  const handleAddRecommendedCombo = () => {
    const available = menuItems.filter((m) => m.isAvailable);
    if (available.length === 0) return;
    setLastSubmittedOrder(null);
    const nextCart: CartMap = {};
    let total = 0;
    const primary = available[0];
    while (total < shopSettings.freeDeliveryThreshold && (nextCart[primary.id] ?? 0) < 10) {
      nextCart[primary.id] = (nextCart[primary.id] ?? 0) + 1;
      total += primary.price;
      if (available.length > 1 && total < shopSettings.freeDeliveryThreshold) {
        const secondary = available[1];
        nextCart[secondary.id] = (nextCart[secondary.id] ?? 0) + 1;
        total += secondary.price;
      }
    }
    setCart(nextCart);
    setCartDrawerOpen(true);
  };

  const handleSubmitOrder = async (payload: {
    customerName: string;
    phone: string;
    locationNote: string;
    note: string;
    paymentMethod: OrderPaymentMethod;
    paymentSlipUrl: string;
    transferTimeNote: string;
  }): Promise<OrderRecord> => {
    const activeUser = auth.currentUser;
    const verifiedUser =
      activeUser && activeUser.emailVerified ? activeUser : null;
    const ownerUid = verifiedUser
      ? verifiedUser.uid
      : getOrCreateGuestOwnerId();

    const orderRef = doc(collection(db, 'orders'));
    const orderId = orderRef.id;
    const dayDigits = selectedDate.slice(-2);
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const orderCode = `KJ-${dayDigits}-${randomSuffix}`;
    const selectedDateInfo = getQuotaDateDisplay(selectedDate, quotasList);

    const paymentStatus: OrderPaymentStatus =
      payload.paymentMethod === 'promptpay_qr' && payload.paymentSlipUrl
        ? 'pending_verify'
        : 'unpaid';

    const orderDocPayload = {
      orderCode,
      ownerUid,
      customerName: payload.customerName,
      phone: payload.phone,
      deliveryDate: selectedDate,
      deliveryTimeLabel:
        selectedDateInfo.timeWindow || shopSettings.deliveryTimeWindow,
      deliveryMethod: pricing.deliveryMethod,
      locationNote: payload.locationNote,
      items: pricing.lineItems,
      quotaUnits: pricing.quotaUnits,
      totalItems: pricing.totalItems,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      grandTotal: pricing.grandTotal,
      status: 'pending' as const,
      paymentMethod: payload.paymentMethod,
      paymentStatus,
      paymentSlipUrl: payload.paymentSlipUrl,
      transferTimeNote: payload.transferTimeNote,
      note: payload.note,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(orderRef, orderDocPayload);

      if (quotaDocsExist[selectedDate]) {
        batch.update(doc(db, 'dailyQuotas', selectedDate), {
          reservedSets: selectedDateInfo.reservedSets + pricing.quotaUnits,
          lastOrderId: orderId,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
    }

    const createdRecord: OrderRecord = {
      id: orderId,
      ...orderDocPayload,
      createdAt: { seconds: Math.floor(Date.now() / 1000) },
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
    if (!verifiedUser) {
      saveGuestOrder(createdRecord);
    }
    setLastSubmittedOrder(createdRecord);
    return createdRecord;
  };

  const handleAttachOrderSlip = async (
    orderId: string,
    paymentSlipUrl: string,
    transferTimeNote: string,
  ) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        paymentMethod: 'promptpay_qr',
        paymentStatus: 'pending_verify',
        paymentSlipUrl,
        transferTimeNote,
        updatedAt: serverTimestamp(),
      });
      updateGuestOrderSlip(orderId, paymentSlipUrl, transferTimeNote);
      setLastSubmittedOrder((prev) =>
        prev && prev.id === orderId
          ? {
              ...prev,
              paymentMethod: 'promptpay_qr',
              paymentStatus: 'pending_verify',
              paymentSlipUrl,
              transferTimeNote,
            }
          : prev,
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleProceedToCheckout = () => {
    setCartDrawerOpen(false);
    const el = document.getElementById('order-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const telHref = `tel:${sanitizePhoneForTel(shopSettings.phoneDisplay)}`;

  return (
    <>
      <div className="min-h-screen bg-neutral-50 text-zinc-900 flex flex-col print:hidden">
        <Navbar
          shopName={shopSettings.shopName}
          totalItems={pricing.totalItems}
          onOpenCart={() => setCartDrawerOpen(true)}
          onOpenOrders={() => setOrdersModalOpen(true)}
        />

        <main className="flex-1">
          <HeroSection shopSettings={shopSettings} quotasList={quotasList} />
          <MenuSection
            menuItems={menuItems}
            shopSettings={shopSettings}
            cart={cart}
            onUpdateItem={handleUpdateItem}
            onAddRecommendedCombo={handleAddRecommendedCombo}
          />
          <ScheduleAndOrderSection
            user={user}
            shopSettings={shopSettings}
            menuItems={menuItems}
            quotasList={quotasList}
            cart={cart}
            pricing={pricing}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            underThresholdMethod={underThresholdMethod}
            onChangeUnderThresholdMethod={setUnderThresholdMethod}
            onUpdateItem={handleUpdateItem}
            onSubmitOrder={handleSubmitOrder}
            lastSubmittedOrder={lastSubmittedOrder}
            onClearReceipt={() => setLastSubmittedOrder(null)}
            onPrintOrder={(order) => setOrdersToPrint([order])}
            onAttachOrderSlip={handleAttachOrderSlip}
          />
        </main>

        <footer className="border-t border-zinc-200 bg-white mt-8">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-zinc-600">
            <div className="space-y-1">
              <p className="font-display font-semibold text-zinc-900">
                {shopSettings.shopName} — {shopSettings.ownersName}
              </p>
              <p className="text-xs text-zinc-500">
                {shopSettings.deliveryTimeWindow} · {shopSettings.addressText} ·{' '}
                {shopSettings.cutoffText}
              </p>
            </div>
            <div className="flex items-center gap-6 text-xs sm:text-sm">
              <a
                href={telHref}
                className="font-medium text-zinc-800 hover:text-amber-700 tabular-nums"
              >
                โทร {shopSettings.phoneDisplay}
              </a>
              <button
                type="button"
                onClick={() => setOrdersModalOpen(true)}
                className="font-medium text-zinc-800 hover:text-amber-700 cursor-pointer"
              >
                ตรวจสอบออเดอร์ / จัดการร้าน
              </button>
            </div>
          </div>
        </footer>

        <CartDrawer
          open={cartDrawerOpen}
          onClose={() => setCartDrawerOpen(false)}
          menuItems={menuItems}
          shopSettings={shopSettings}
          cart={cart}
          pricing={pricing}
          onUpdateItem={handleUpdateItem}
          onProceedToCheckout={handleProceedToCheckout}
        />

        <OrdersAndVendorModal
          open={ordersModalOpen}
          onClose={() => setOrdersModalOpen(false)}
          user={user}
          authReady={authReady}
          shopSettings={shopSettings}
          menuItems={menuItems}
          quotasList={quotasList}
          onPrintOrders={(selectedOrders) => setOrdersToPrint(selectedOrders)}
          onPrintAccountingReport={(payload) =>
            setAccountingPrintPayload(payload)
          }
        />
      </div>

      <PrintableBillModal
        orders={ordersToPrint}
        shopSettings={shopSettings}
        quotasList={quotasList}
        onClose={() => setOrdersToPrint([])}
      />

      <PrintableAccountingModal
        payload={accountingPrintPayload}
        shopSettings={shopSettings}
        onClose={() => setAccountingPrintPayload(null)}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
