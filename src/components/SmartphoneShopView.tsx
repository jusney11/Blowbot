import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useVauls } from '../context/VaulsContext';
import {
  compressImageToDataUrl,
  formatDateTime,
  formatPhp,
  formatPhpWhole,
  generateSafeId,
  parseUserFriendlyError,
  timestampToMillis,
} from '../lib/format';
import {
  adminSaveShopProduct,
  adminUpdateShopRedemptionStatus,
  fetchAdminShopCatalog,
  fetchAdminShopRedemptions,
  fetchMyShopRedemptions,
  fetchShopProducts,
  redeemShopSmartphone,
  type ShopRedeemInsufficientError,
} from '../services/vaulsService';
import {
  AppView,
  type ShopProductDoc,
  type ShopRedemptionDoc,
  type ShopRedemptionStatus,
} from '../types/vauls';
import { GrindBotMascot } from './BrandLogo';

type ShopViewTab = 'catalog' | 'redemptions' | 'admin';
type AdminShopSubTab = 'products' | 'requests';

const SHOP_CATEGORIES = [
  'All',
  'Samsung',
  'Realme',
  'Xiaomi',
  'POCO',
  'Infinix',
  'TECNO',
  'OPPO',
  'vivo',
] as const;

const REDEMPTION_STATUS_OPTIONS: Array<{
  value: ShopRedemptionStatus;
  label: string;
}> = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'rejected', label: 'Rejected (Refund)' },
  { value: 'cancelled', label: 'Cancelled' },
];

const STATUS_STYLE_MAP: Record<
  ShopRedemptionStatus,
  {
    label: string;
    badgeClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  pending: {
    label: 'Pending',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    Icon: Clock,
  },
  approved: {
    label: 'Approved',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    Icon: CheckCircle2,
  },
  processing: {
    label: 'Processing',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    Icon: Package,
  },
  shipped: {
    label: 'Shipped',
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-300',
    Icon: Truck,
  },
  in_transit: {
    label: 'In Transit',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    Icon: Truck,
  },
  delivered: {
    label: 'Delivered',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    Icon: PackageCheck,
  },
  rejected: {
    label: 'Rejected',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    Icon: XCircle,
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    Icon: XCircle,
  },
};

function BrandWordmark({ brand }: { brand: string }) {
  const key = brand.trim().toLowerCase();
  if (key === 'samsung') {
    return (
      <span className="font-display text-[11px] sm:text-[12px] font-black tracking-[0.14em] text-[#08246E] uppercase">
        SAMSUNG
      </span>
    );
  }
  if (key === 'realme') {
    return (
      <span className="font-display text-[13px] sm:text-[14px] font-extrabold tracking-tight text-amber-600 lowercase">
        realme
      </span>
    );
  }
  if (key === 'xiaomi') {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-[7px] bg-gradient-to-br from-orange-500 to-orange-600 text-white font-display text-[11px] font-black tracking-tighter shadow-sm">
        mi
      </span>
    );
  }
  if (key === 'poco') {
    return (
      <span className="font-display text-[12px] sm:text-[13px] font-black tracking-[0.06em] text-amber-700 uppercase">
        POCO
      </span>
    );
  }
  if (key === 'infinix') {
    return (
      <span className="font-display text-[12px] sm:text-[13px] font-bold tracking-tight text-slate-900">
        Infinix
      </span>
    );
  }
  if (key === 'tecno') {
    return (
      <span className="font-display text-[11px] sm:text-[12px] font-black tracking-[0.1em] text-sky-700 uppercase">
        TECNO
      </span>
    );
  }
  if (key === 'oppo') {
    return (
      <span className="font-display text-[13px] sm:text-[14px] font-extrabold tracking-wide text-emerald-700 lowercase">
        oppo
      </span>
    );
  }
  if (key === 'vivo') {
    return (
      <span className="font-display text-[13px] sm:text-[14px] font-extrabold tracking-tight text-blue-700 lowercase">
        vivo
      </span>
    );
  }
  return (
    <span className="font-display text-[11px] font-extrabold tracking-wider text-[#08246E] uppercase">
      {brand}
    </span>
  );
}

function NeonShopCartIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="neonCartGrad" x1="4" y1="6" x2="40" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="50%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        d="M6 10H11.5L15.8 27.2C16.2 28.8 17.6 30 19.3 30H33.5C35.1 30 36.5 28.9 36.9 27.3L39.5 16.5H13.5"
        stroke="url(#neonCartGrad)"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 21H37.5M22 16.5V29.5M29.5 16.5V29.5"
        stroke="#7DD3FC"
        strokeOpacity="0.7"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="19" cy="35.5" r="2.8" stroke="url(#neonCartGrad)" strokeWidth="2.4" />
      <circle cx="33" cy="35.5" r="2.8" stroke="url(#neonCartGrad)" strokeWidth="2.4" />
    </svg>
  );
}

function GlowingBlueWalletIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="shopWalletBody" x1="4" y1="8" x2="40" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#041963" />
        </linearGradient>
        <linearGradient id="shopWalletEdge" x1="6" y1="8" x2="38" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <path
        d="M9 14.5L31.5 8.5C33.4 8 35.3 9.2 35.7 11.1L36.5 14.5"
        stroke="#BAE6FD"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="6"
        y="13.5"
        width="31"
        height="23"
        rx="6"
        fill="url(#shopWalletBody)"
        stroke="url(#shopWalletEdge)"
        strokeWidth="1.8"
      />
      <path
        d="M27.5 21H38.5C39.6 21 40.5 21.9 40.5 23V27C40.5 28.1 39.6 29 38.5 29H27.5C25.6 29 24 27.4 24 25.5V24.5C24 22.6 25.6 21 27.5 21Z"
        fill="#031347"
        stroke="#E0F2FE"
        strokeWidth="1.6"
      />
      <circle cx="29" cy="25" r="2.1" fill="#FDE047" />
    </svg>
  );
}

function FourPointEdgeStar({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 1L14.2 9.8L23 12L14.2 14.2L12 23L9.8 14.2L1 12L9.8 9.8L12 1Z"
        fill="#E0F2FE"
      />
    </svg>
  );
}

interface ProductEditorDraft {
  productId?: string;
  sortOrder: number;
  brand: string;
  category: string;
  name: string;
  seriesLabel: string;
  pricePhp: string;
  specs: string;
  imageUrl: string;
  stock: string;
  enabled: boolean;
}

function createEmptyProductDraft(nextSortOrder: number): ProductEditorDraft {
  return {
    productId: undefined,
    sortOrder: nextSortOrder,
    brand: 'Samsung',
    category: 'Samsung',
    name: '',
    seriesLabel: 'Samsung Galaxy A Series',
    pricePhp: '9999',
    specs: '6.6" AMOLED 120Hz · 8GB RAM · 128GB · 5000mAh',
    imageUrl: '/assets/shop/samsung-galaxy-a55-5g.png',
    stock: '10',
    enabled: true,
  };
}

export function SmartphoneShopView() {
  const {
    userDoc,
    walletDoc,
    payoutProfileDoc,
    shopRedemptions: contextRedemptions,
    campaignState,
    navigateToGifts,
    isAdmin,
    setActiveView,
    pushToast,
  } = useVauls();

  const [activeTab, setActiveTab] = useState<ShopViewTab>('catalog');
  const [products, setProducts] = useState<ShopProductDoc[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // My Redemptions live list (synced with context + dedicated server endpoint)
  const [fetchedRedemptions, setFetchedRedemptions] = useState<ShopRedemptionDoc[] | null>(null);
  const [loadingRedemptions, setLoadingRedemptions] = useState(false);

  // Redeem modal states
  const [confirmProduct, setConfirmProduct] = useState<ShopProductDoc | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [recipientName, setRecipientName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [submittingRedeem, setSubmittingRedeem] = useState(false);

  // Insufficient balance modal state
  const [insufficientModal, setInsufficientModal] = useState<{
    product: ShopProductDoc;
    requiredCents: number;
    availableCents: number;
    remainingCents: number;
  } | null>(null);

  // Celebratory success modal state
  const [successRedemption, setSuccessRedemption] = useState<ShopRedemptionDoc | null>(null);

  // Admin state
  const [adminSubTab, setAdminSubTab] = useState<AdminShopSubTab>('products');
  const [adminProducts, setAdminProducts] = useState<ShopProductDoc[]>([]);
  const [adminRedemptions, setAdminRedemptions] = useState<ShopRedemptionDoc[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminProductSearch, setAdminProductSearch] = useState('');
  const [adminStatusFilter, setAdminStatusFilter] = useState<string>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorDraft, setEditorDraft] = useState<ProductEditorDraft>(() =>
    createEmptyProductDraft(21)
  );
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Per-redemption inline admin drafts
  const [statusDrafts, setStatusDrafts] = useState<
    Record<string, { status: ShopRedemptionStatus; trackingNumber: string; adminNote: string }>
  >({});
  const [updatingRedemptionId, setUpdatingRedemptionId] = useState<string | null>(null);

  const availableCents = walletDoc?.availableBalanceCents ?? 0;

  const loadCatalog = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingCatalog(true);
    }
    setCatalogError(null);
    try {
      const list = await fetchShopProducts();
      setProducts(list);
    } catch (err) {
      setCatalogError(parseUserFriendlyError(err));
    } finally {
      if (!silent) {
        setLoadingCatalog(false);
      }
    }
  }, []);

  const loadMyRedemptions = useCallback(async () => {
    setLoadingRedemptions(true);
    try {
      const list = await fetchMyShopRedemptions();
      setFetchedRedemptions(list);
    } catch {
      // Fallback to contextRedemptions cleanly
    } finally {
      setLoadingRedemptions(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAdmin(true);
    setAdminError(null);
    try {
      const [cat, reqs] = await Promise.all([
        fetchAdminShopCatalog(),
        fetchAdminShopRedemptions(),
      ]);
      setAdminProducts(cat);
      setAdminRedemptions(reqs);
      setStatusDrafts((prev) => {
        const next = { ...prev };
        for (const r of reqs) {
          if (!next[r.redemptionId]) {
            next[r.redemptionId] = {
              status: r.status,
              trackingNumber: r.trackingNumber || '',
              adminNote: r.adminNote || '',
            };
          }
        }
        return next;
      });
    } catch (err) {
      setAdminError(parseUserFriendlyError(err));
    } finally {
      setLoadingAdmin(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (activeTab === 'redemptions') {
      void loadMyRedemptions();
    } else if (activeTab === 'admin' && isAdmin) {
      void loadAdminData();
    }
  }, [activeTab, isAdmin, loadAdminData, loadMyRedemptions]);

  // Merge context + fetched redemptions so updates appear immediately without duplicate rows
  const myRedemptions = useMemo(() => {
    const map = new Map<string, ShopRedemptionDoc>();
    for (const r of contextRedemptions) {
      map.set(r.redemptionId, r);
    }
    if (fetchedRedemptions) {
      for (const r of fetchedRedemptions) {
        map.set(r.redemptionId, r);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)
    );
  }, [contextRedemptions, fetchedRedemptions]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All') {
        const catMatch =
          p.category.toLowerCase() === selectedCategory.toLowerCase() ||
          p.brand.toLowerCase() === selectedCategory.toLowerCase();
        if (!catMatch) return false;
      }
      if (!q) return true;
      const hay = `${p.name} ${p.brand} ${p.category} ${p.seriesLabel} ${p.specs}`.toLowerCase();
      return hay.includes(q);
    });
  }, [products, searchQuery, selectedCategory]);

  const buildDefaultShippingAddress = useCallback(() => {
    if (!payoutProfileDoc) return '';
    if (payoutProfileDoc.completeAddress) {
      return [
        payoutProfileDoc.completeAddress,
        payoutProfileDoc.cityMunicipality,
        payoutProfileDoc.provinceState,
        payoutProfileDoc.postalCode,
      ]
        .map((s) => (s || '').trim())
        .filter(Boolean)
        .join(', ');
    }
    return [
      payoutProfileDoc.houseNumber,
      payoutProfileDoc.street,
      payoutProfileDoc.barangayDistrict,
      payoutProfileDoc.cityMunicipality,
      payoutProfileDoc.provinceState,
      payoutProfileDoc.postalCode,
    ]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(', ');
  }, [payoutProfileDoc]);

  const handleClickRedeem = (product: ShopProductDoc) => {
    if (!product.enabled) {
      pushToast('info', 'Unavailable', 'This smartphone is currently unavailable.');
      return;
    }
    if (product.stock <= 0) {
      pushToast('info', 'Out of Stock', `${product.name} is currently out of stock.`);
      return;
    }

    if (availableCents < product.priceCents) {
      setInsufficientModal({
        product,
        requiredCents: product.priceCents,
        availableCents,
        remainingCents: Math.max(0, product.priceCents - availableCents),
      });
      return;
    }

    setIdempotencyKey(generateSafeId('shopreq'));
    setRecipientName(payoutProfileDoc?.fullLegalName || userDoc?.fullName || '');
    setContactPhone(
      payoutProfileDoc?.phoneNumber ||
        payoutProfileDoc?.gcashNumber ||
        payoutProfileDoc?.paymayaNumber ||
        ''
    );
    setShippingAddress(buildDefaultShippingAddress());
    setConfirmProduct(product);
  };

  const handleConfirmRedemption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmProduct || submittingRedeem) return;
    setSubmittingRedeem(true);
    try {
      const result = await redeemShopSmartphone({
        productId: confirmProduct.productId,
        idempotencyKey,
        recipientName: recipientName.trim(),
        contactPhone: contactPhone.trim(),
        shippingAddress: shippingAddress.trim(),
      });

      // Immediately update stock locally and refresh catalog in background
      if (typeof result.remainingStock === 'number') {
        const nextStock = result.remainingStock;
        const targetId = confirmProduct.productId;
        setProducts((prev) =>
          prev.map((item) =>
            item.productId === targetId ? { ...item, stock: nextStock } : item
          )
        );
      }
      setFetchedRedemptions((prev) => {
        const existing = prev ?? [];
        const filtered = existing.filter(
          (r) => r.redemptionId !== result.redemption.redemptionId
        );
        return [result.redemption, ...filtered];
      });
      setConfirmProduct(null);
      setSuccessRedemption(result.redemption);
      void loadCatalog(true);
    } catch (err) {
      const shopErr = err as ShopRedeemInsufficientError;
      if (shopErr.code === 'INSUFFICIENT_BALANCE') {
        const required = shopErr.requiredCents ?? confirmProduct.priceCents;
        const available = shopErr.availableBalanceCents ?? availableCents;
        const remaining =
          shopErr.remainingNeededCents ?? Math.max(0, required - available);
        setConfirmProduct(null);
        setInsufficientModal({
          product: confirmProduct,
          requiredCents: required,
          availableCents: available,
          remainingCents: remaining,
        });
      } else {
        pushToast('error', 'Redemption Failed', parseUserFriendlyError(err));
        if (shopErr.code === 'OUT_OF_STOCK' || shopErr.code === 'PRODUCT_DISABLED') {
          setConfirmProduct(null);
          void loadCatalog(true);
        }
      }
    } finally {
      setSubmittingRedeem(false);
    }
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast('success', `${label} Copied`, value);
    } catch {
      pushToast('info', label, value);
    }
  };

  // Admin handlers
  const openAddProductModal = () => {
    const maxSort = adminProducts.reduce((acc, p) => Math.max(acc, p.sortOrder || 0), 0);
    setEditorDraft(createEmptyProductDraft(maxSort + 1));
    setEditorOpen(true);
  };

  const openEditProductModal = (product: ShopProductDoc) => {
    setEditorDraft({
      productId: product.productId,
      sortOrder: product.sortOrder || 1,
      brand: product.brand,
      category: product.category,
      name: product.name,
      seriesLabel: product.seriesLabel,
      pricePhp: String(Math.round(product.priceCents / 100)),
      specs: product.specs,
      imageUrl: product.imageUrl,
      stock: String(product.stock),
      enabled: product.enabled,
    });
    setEditorOpen(true);
  };

  const handleAdminImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 520, 0.84, 260000);
      setEditorDraft((prev) => ({ ...prev, imageUrl: dataUrl }));
      pushToast('success', 'Product Image Ready', 'Click Save Product to apply the new photo.');
    } catch (err) {
      pushToast('error', 'Image Upload Failed', parseUserFriendlyError(err));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveAdminProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProduct) return;
    const priceNumber = Number(editorDraft.pricePhp);
    const stockNumber = Number(editorDraft.stock);
    if (!Number.isFinite(priceNumber) || priceNumber <= 0) {
      pushToast('error', 'Invalid Price', 'Enter a valid price in Philippine Pesos (₱).');
      return;
    }
    if (!Number.isFinite(stockNumber) || stockNumber < 0) {
      pushToast('error', 'Invalid Stock', 'Stock quantity must be 0 or greater.');
      return;
    }

    setSavingProduct(true);
    try {
      const res = await adminSaveShopProduct({
        productId: editorDraft.productId,
        sortOrder: Number(editorDraft.sortOrder) || 99,
        brand: editorDraft.brand.trim(),
        category: editorDraft.category.trim() || editorDraft.brand.trim(),
        name: editorDraft.name.trim(),
        seriesLabel: editorDraft.seriesLabel.trim(),
        priceCents: Math.round(priceNumber * 100),
        specs: editorDraft.specs.trim(),
        imageUrl: editorDraft.imageUrl.trim(),
        stock: Math.floor(stockNumber),
        enabled: editorDraft.enabled,
      });
      setAdminProducts(res.products);
      setProducts(res.products.filter((p) => p.enabled));
      setEditorOpen(false);
      pushToast(
        'success',
        editorDraft.productId ? 'Product Updated' : 'Smartphone Added',
        `${res.product.name} (${formatPhpWhole(res.product.priceCents)}) saved.`
      );
    } catch (err) {
      pushToast('error', 'Save Failed', parseUserFriendlyError(err));
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickToggleEnabled = async (product: ShopProductDoc) => {
    try {
      const res = await adminSaveShopProduct({
        productId: product.productId,
        sortOrder: product.sortOrder,
        brand: product.brand,
        category: product.category,
        name: product.name,
        seriesLabel: product.seriesLabel,
        priceCents: product.priceCents,
        specs: product.specs,
        imageUrl: product.imageUrl,
        stock: product.stock,
        enabled: !product.enabled,
      });
      setAdminProducts(res.products);
      setProducts(res.products.filter((p) => p.enabled));
      pushToast(
        'info',
        res.product.enabled ? 'Product Enabled' : 'Product Disabled',
        `${res.product.name} is now ${res.product.enabled ? 'visible' : 'hidden'} in the shop.`
      );
    } catch (err) {
      pushToast('error', 'Update Failed', parseUserFriendlyError(err));
    }
  };

  const handleAdminUpdateRedemption = async (redemption: ShopRedemptionDoc) => {
    const draft = statusDrafts[redemption.redemptionId] || {
      status: redemption.status,
      trackingNumber: redemption.trackingNumber || '',
      adminNote: redemption.adminNote || '',
    };
    setUpdatingRedemptionId(redemption.redemptionId);
    try {
      const res = await adminUpdateShopRedemptionStatus({
        redemptionId: redemption.redemptionId,
        status: draft.status,
        trackingNumber: draft.trackingNumber.trim(),
        adminNote: draft.adminNote.trim(),
      });
      setAdminRedemptions(res.redemptions);
      setStatusDrafts((prev) => ({
        ...prev,
        [redemption.redemptionId]: {
          status: res.redemption.status,
          trackingNumber: res.redemption.trackingNumber,
          adminNote: res.redemption.adminNote,
        },
      }));
      if (draft.status === 'rejected') {
        void loadCatalog(true);
      }
      pushToast(
        'success',
        'Redemption Updated',
        `${redemption.referenceNumber} set to ${draft.status.toUpperCase()}.`
      );
    } catch (err) {
      pushToast('error', 'Status Update Failed', parseUserFriendlyError(err));
    } finally {
      setUpdatingRedemptionId(null);
    }
  };

  const filteredAdminProducts = useMemo(() => {
    const q = adminProductSearch.trim().toLowerCase();
    if (!q) return adminProducts;
    return adminProducts.filter((p) =>
      `${p.name} ${p.brand} ${p.category} ${p.seriesLabel}`.toLowerCase().includes(q)
    );
  }, [adminProducts, adminProductSearch]);

  const filteredAdminRedemptions = useMemo(() => {
    if (adminStatusFilter === 'all') return adminRedemptions;
    return adminRedemptions.filter((r) => r.status === adminStatusFilter);
  }, [adminRedemptions, adminStatusFilter]);

  return (
    <div className="vauls-me-canvas -mx-4 -mt-5 px-4 pt-5 pb-10 sm:mx-0 sm:mt-0 sm:px-6 sm:pt-6 sm:pb-10 sm:rounded-[32px] relative overflow-hidden">
      <div className="max-w-6xl mx-auto space-y-5 relative z-10">
        {/* 1. SMARTPHONE SHOP HEADER (Me-Style Cobalt Hero Card + Frosted Navigation) */}
        <header className="space-y-4">
          <div className="vauls-me-user-card rounded-[24px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            {/* Top Mobile Row: Back + Cart on Left, Balance Badge on Right */}
            <div className="flex items-center justify-between lg:justify-start gap-2.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveView(AppView.HOME)}
                  aria-label="Back to Home"
                  className="w-11 h-11 rounded-2xl bg-white/15 hover:bg-white/25 border border-sky-200/45 flex items-center justify-center text-white shrink-0 active:scale-95 transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'redemptions' ? 'catalog' : 'redemptions')}
                  aria-label="Open My Redemptions"
                  title="My Redemptions"
                  className="relative w-11 h-11 rounded-2xl bg-white/10 hover:bg-white/20 border border-sky-200/35 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shrink-0"
                >
                  <NeonShopCartIcon className="w-8 h-8" />
                  {myRedemptions.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 border border-white text-[10px] font-black text-slate-950 flex items-center justify-center font-mono-num">
                      {myRedemptions.length > 9 ? '9+' : myRedemptions.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Compact Wallet Pill shown inline on mobile/tablet right side */}
              <div className="lg:hidden rounded-2xl bg-[#031347]/80 border border-sky-300/40 px-3 py-2 flex items-center gap-2.5">
                <GlowingBlueWalletIcon className="w-8 h-8 shrink-0" />
                <div className="min-w-0 leading-tight">
                  <p className="text-[9px] font-extrabold tracking-[0.14em] text-sky-200/90 uppercase">
                    YOUR BALANCE
                  </p>
                  <p className="font-mono-num text-sm sm:text-base font-black text-amber-300 tracking-tight whitespace-nowrap">
                    {formatPhp(availableCents)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView(AppView.TASKS)}
                  aria-label="Earn more balance"
                  title="Earn more GrindBotPHP balance"
                  className="w-7 h-7 rounded-full bg-blue-600 hover:bg-sky-500 border border-sky-200/75 flex items-center justify-center text-white active:scale-95 transition-transform shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.8]" />
                </button>
              </div>
            </div>

            {/* Center Mascot + SMARTPHONE SHOP Title + Subtitle */}
            <div className="flex flex-col items-center text-center -mt-1 lg:mt-0 lg:flex-1">
              <GrindBotMascot className="w-14 h-12 sm:w-16 sm:h-14 -mb-1" pose="hero" />
              <h1 className="font-display text-[24px] sm:text-3xl lg:text-[36px] font-black tracking-[0.04em] text-white uppercase leading-none">
                SMARTPHONE SHOP
              </h1>
              <p className="text-xs sm:text-sm font-medium text-sky-100/90 mt-1.5 max-w-md leading-snug">
                Redeem your favorite smartphones using your GrindBotPHP balance.
              </p>
            </div>

            {/* Desktop Wallet Card */}
            <div className="hidden lg:flex rounded-2xl bg-[#031347]/80 border border-sky-300/40 px-4 py-2.5 items-center gap-3 shrink-0">
              <GlowingBlueWalletIcon className="w-10 h-10 shrink-0" />
              <div className="min-w-0 leading-tight">
                <p className="text-[10px] font-extrabold tracking-[0.15em] text-sky-200/90 uppercase">
                  YOUR BALANCE
                </p>
                <p className="font-mono-num text-xl font-black text-amber-300 tracking-tight whitespace-nowrap">
                  {formatPhp(availableCents)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView(AppView.TASKS)}
                aria-label="Earn more balance"
                title="Earn more GrindBotPHP balance"
                className="w-8 h-8 rounded-full bg-blue-600 hover:bg-sky-500 border border-sky-200/80 flex items-center justify-center text-white active:scale-95 transition-transform shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.8]" />
              </button>
            </div>
          </div>

          {/* Sub-Navigation Switcher: Paid Shop Catalog | My Redemptions | Admin */}
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2.5 pt-1">
            <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl vauls-me-glass-card">
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className={`min-h-[38px] px-3.5 sm:px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  activeTab === 'catalog'
                    ? 'vauls-me-primary-pill text-white'
                    : 'text-[#08246E] hover:bg-blue-50'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>Shop ({products.length || 20})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('redemptions')}
                className={`min-h-[38px] px-3.5 sm:px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  activeTab === 'redemptions'
                    ? 'vauls-me-primary-pill text-white'
                    : 'text-[#08246E] hover:bg-blue-50'
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span>My Redemptions</span>
                {myRedemptions.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-num ${
                      activeTab === 'redemptions'
                        ? 'bg-white/20 text-white'
                        : 'bg-blue-100 text-[#08246E]'
                    }`}
                  >
                    {myRedemptions.length}
                  </span>
                )}
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className={`min-h-[38px] px-3.5 sm:px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                    activeTab === 'admin'
                      ? 'vauls-me-primary-pill text-white'
                      : 'text-[#08246E] hover:bg-blue-50'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin</span>
                </button>
              )}
            </div>

            {activeTab === 'catalog' && (
              <p className="hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-white/90 bg-[#041963]/55 px-3 py-1.5 rounded-full border border-sky-200/30">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Server-Verified Balance &amp; Stock Reservation</span>
              </p>
            )}
          </div>

          {/* Search Bar + Brand Category Filter Pills (Catalog View) */}
          {activeTab === 'catalog' && (
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              {/* Search Input */}
              <div className="vauls-me-glass-card rounded-full flex items-center gap-2.5 px-4 min-h-[46px] w-full md:max-w-[330px] shrink-0">
                <Search className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search for a smartphone..."
                  aria-label="Search smartphones"
                  className="w-full bg-transparent text-xs sm:text-sm text-[#08246E] placeholder:text-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="text-slate-500 hover:text-[#08246E] p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Horizontally Scrollable Brand Category Pills */}
              <div
                role="tablist"
                aria-label="Smartphone brands"
                className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
              >
                {SHOP_CATEGORIES.map((category) => {
                  const isSelected = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedCategory(category)}
                      className={`min-h-[40px] px-4 rounded-full text-xs sm:text-[13px] font-extrabold whitespace-nowrap shrink-0 active:scale-95 transition-all ${
                        isSelected
                          ? 'vauls-me-primary-pill text-white'
                          : 'vauls-me-glass-card text-[#08246E] hover:bg-white'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </header>

        {/* ==================================================================
            TAB 1: 20-SMARTPHONE CATALOG GRID
           ================================================================== */}
        {activeTab === 'catalog' && (
          <section aria-label="Smartphone Catalog" className="space-y-5">
            {searchQuery.trim().toLowerCase() === 'redeem' &&
              campaignState?.campaignType === 'free_cellphone' &&
              campaignState?.status === 'active' && (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm font-bold text-[#08246E]">
                    Looking for your active Free Cellphone progress?
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateToGifts('cellphone')}
                    className="vauls-me-primary-pill min-h-[38px] px-4 rounded-xl text-xs font-black text-white shrink-0"
                  >
                    Open Free Cellphone
                  </button>
                </div>
              )}
            {loadingCatalog ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-[20px] vauls-me-glass-card p-4 h-[290px] animate-pulse flex flex-col justify-between"
                  >
                    <div className="h-4 w-16 rounded bg-blue-100" />
                    <div className="h-28 w-24 mx-auto rounded-xl bg-blue-50" />
                    <div className="space-y-2">
                      <div className="h-3.5 w-3/4 mx-auto rounded bg-blue-100" />
                      <div className="h-5 w-1/2 mx-auto rounded bg-amber-100" />
                      <div className="h-9 w-full rounded-full bg-blue-200" />
                    </div>
                  </div>
                ))}
              </div>
            ) : catalogError ? (
              <div className="vauls-me-glass-card rounded-3xl p-8 text-center space-y-3 border-rose-300">
                <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
                <p className="text-sm font-extrabold text-[#08246E]">Could Not Load Smartphone Catalog</p>
                <p className="text-xs text-slate-600">{catalogError}</p>
                <button
                  type="button"
                  onClick={() => void loadCatalog()}
                  className="vauls-me-primary-pill px-5 py-2.5 rounded-full text-xs font-extrabold text-white inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="vauls-me-glass-card rounded-3xl p-10 text-center space-y-3">
                <Search className="w-9 h-9 text-[#1D4ED8] mx-auto opacity-80" />
                <p className="text-base font-extrabold text-[#08246E]">No Matching Smartphones Found</p>
                <p className="text-xs text-slate-600">
                  Try clearing your search or selecting the All category filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                  }}
                  className="vauls-me-primary-pill px-5 py-2.5 rounded-full text-xs font-extrabold text-white"
                >
                  Show All Smartphones
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
                {filteredProducts.map((product) => {
                  const inStock = product.stock > 0;

                  return (
                    <article
                      key={product.productId}
                      className="vauls-me-glass-card rounded-[20px] p-2.5 sm:p-3 flex flex-col justify-between gap-2 transition-transform hover:-translate-y-0.5"
                    >
                      {/* Top Section: Brand Badge + Large Smartphone Photo */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1 min-h-[24px]">
                          <BrandWordmark brand={product.brand} />
                          {inStock && product.stock <= 5 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[9px] font-bold text-amber-800 whitespace-nowrap">
                              {product.stock} left
                            </span>
                          )}
                        </div>

                        <div className="bg-[#F0F7FF] border border-blue-100 rounded-2xl py-1.5 px-1 flex items-center justify-center h-[110px] sm:h-[126px]">
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="max-h-[104px] sm:max-h-[120px] w-auto object-contain select-none"
                          />
                        </div>
                      </div>

                      {/* Middle Section: Model Name + Short Specs + PHP Price + Stock */}
                      <div className="text-center space-y-1 flex-1 flex flex-col justify-end">
                        <h2 className="font-display text-[12.5px] sm:text-[13.5px] font-extrabold text-[#08246E] leading-tight line-clamp-2 min-h-[2.1rem] flex items-center justify-center">
                          {product.name}
                        </h2>
                        <p className="text-[10px] sm:text-[10.5px] text-slate-600 leading-snug line-clamp-2 min-h-[1.8rem]">
                          {product.specs}
                        </p>
                        <p className="font-mono-num text-[18px] sm:text-[21px] font-black text-amber-700 tracking-tight leading-none pt-0.5">
                          {formatPhpWhole(product.priceCents)}
                        </p>

                        <div className="flex items-center justify-center gap-1 pt-0.5">
                          {inStock ? (
                            <>
                              <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                              </span>
                              <span className="text-[10.5px] sm:text-[11px] font-bold text-emerald-700">
                                In Stock ({product.stock})
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span className="text-[10.5px] sm:text-[11px] font-bold text-rose-600">
                                Out of Stock
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* REDEEM CTA Button */}
                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={() => handleClickRedeem(product)}
                        className={`w-full min-h-[38px] sm:min-h-[40px] rounded-full text-xs sm:text-[13px] font-black uppercase tracking-[0.08em] flex items-center justify-center transition-opacity ${
                          inStock
                            ? 'vauls-me-primary-pill text-white hover:opacity-95'
                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <span>{inStock ? 'REDEEM' : 'OUT OF STOCK'}</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Clear Product Availability & Redemption Terms Disclosure */}
            <div className="vauls-me-glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-[#08246E]">
                    GrindBotPHP Smartphone Redemption Conditions &amp; Availability
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    All redemptions are verified against your live GrindBotPHP wallet balance on our server.
                    Stock is reserved upon confirmation and deducted once. Orders are reviewed and
                    fulfilled by authorized administrators; if a redemption is ever rejected, 100% of
                    the deducted PHP balance is automatically refunded to your GrindBotPHP wallet.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('redemptions')}
                className="vauls-me-primary-pill min-h-[38px] px-4 rounded-xl text-xs font-bold text-white whitespace-nowrap shrink-0"
              >
                My Redemptions ({myRedemptions.length})
              </button>
            </div>
          </section>
        )}

        {/* ==================================================================
            TAB 2: MY REDEMPTIONS HISTORY
           ================================================================== */}
        {activeTab === 'redemptions' && (
          <section aria-label="My Redemptions" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-black text-white uppercase tracking-wide flex items-center gap-2">
                  <Package className="w-5 h-5 text-cyan-200" />
                  <span>MY REDEMPTIONS</span>
                </h2>
                <p className="text-xs text-sky-100/85">
                  Track every smartphone redemption, reference number, and live delivery status.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingRedemptions}
                onClick={() => void loadMyRedemptions()}
                className="vauls-me-glass-card min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold text-[#08246E] inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#1D4ED8] ${loadingRedemptions ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {loadingRedemptions && myRedemptions.length === 0 ? (
              <div className="vauls-me-glass-card rounded-3xl p-10 text-center space-y-3">
                <Loader2 className="w-7 h-7 text-[#1D4ED8] animate-spin mx-auto" />
                <p className="text-xs text-slate-600">Loading your redemption history...</p>
              </div>
            ) : myRedemptions.length === 0 ? (
              <div className="vauls-me-glass-card rounded-3xl p-10 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-blue-100 border border-blue-200 flex items-center justify-center mx-auto">
                  <ShoppingBag className="w-8 h-8 text-[#1D4ED8]" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-extrabold text-[#08246E]">No Redemptions Yet</p>
                  <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                    Browse our 20 featured smartphones and redeem your favorite device once your
                    GrindBotPHP balance is ready.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className="vauls-me-primary-pill px-6 py-2.5 rounded-full text-xs font-black uppercase tracking-wider text-white"
                >
                  Explore Smartphones
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {myRedemptions.map((item) => {
                  const statusInfo = STATUS_STYLE_MAP[item.status] || STATUS_STYLE_MAP.pending;
                  const StatusIcon = statusInfo.Icon;

                  return (
                    <div
                      key={item.redemptionId}
                      className="vauls-me-glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-16 h-20 rounded-xl bg-[#F0F7FF] border border-blue-200 p-1.5 flex items-center justify-center shrink-0">
                          <img
                            src={item.productImageUrl}
                            alt={item.productName}
                            referrerPolicy="no-referrer"
                            className="max-h-full w-auto object-contain"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                              {item.productBrand}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${statusInfo.badgeClass}`}
                            >
                              <StatusIcon className="w-3 h-3 shrink-0" />
                              <span>{statusInfo.label}</span>
                            </span>
                            {item.status === 'rejected' && item.refunded && (
                              <span className="text-[10px] font-bold text-emerald-700">
                                · Balance Refunded
                              </span>
                            )}
                          </div>

                          <h3 className="font-display text-sm sm:text-base font-extrabold text-[#08246E] truncate">
                            {item.productName}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                            <span>{formatDateTime(item.createdAt)}</span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(item.referenceNumber, 'Reference Number')
                              }
                              className="inline-flex items-center gap-1 font-mono-num font-bold text-[#1D4ED8] hover:text-blue-800"
                            >
                              <span>Ref: {item.referenceNumber}</span>
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>

                          {(item.recipientName || item.shippingAddress) && (
                            <p className="text-[11px] text-slate-500 truncate">
                              Deliver to: {[item.recipientName, item.contactPhone, item.shippingAddress]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}

                          {item.trackingNumber && (
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-num text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1 mt-1">
                              <Truck className="w-3.5 h-3.5 shrink-0" />
                              <span>Tracking: {item.trackingNumber}</span>
                            </div>
                          )}

                          {item.adminNote && (
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 mt-1">
                              Admin Note: {item.adminNote}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="sm:text-right border-t sm:border-t-0 sm:border-l border-blue-200 pt-3 sm:pt-0 sm:pl-4 flex sm:flex-col items-center sm:items-end justify-between shrink-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          {item.amountCents === 0 ? 'Giveaway Order' : 'Amount Deducted'}
                        </span>
                        <span className="font-mono-num text-lg sm:text-xl font-black text-amber-700">
                          {item.amountCents === 0 ? 'FREE · ₱0' : formatPhpWhole(item.amountCents)}
                        </span>
                        {item.estimatedDeliveryLabel && (
                          <span className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                            Est. {item.estimatedDeliveryLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ==================================================================
            TAB 3: ADMIN SHOP MANAGER (AUTHORIZED ADMINISTRATORS ONLY)
           ================================================================== */}
        {activeTab === 'admin' && isAdmin && (
          <section aria-label="Admin Shop Manager" className="space-y-4">
            <div className="vauls-me-glass-card rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-black text-[#08246E] flex items-center gap-2">
                  <Shield className="w-5 h-5 text-amber-600" />
                  <span>Smartphone Shop Admin Manager</span>
                </h2>
                <p className="text-xs text-slate-600">
                  Edit smartphone catalog prices, stock, specs, images, and fulfill redemption
                  requests.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openAddProductModal}
                  className="vauls-me-primary-pill min-h-[40px] px-4 rounded-xl text-xs font-extrabold text-white inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Smartphone</span>
                </button>
                <button
                  type="button"
                  disabled={loadingAdmin}
                  onClick={() => void loadAdminData()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-bold text-[#08246E] inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#1D4ED8] ${loadingAdmin ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAdminSubTab('products')}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold ${
                  adminSubTab === 'products'
                    ? 'vauls-me-primary-pill text-white'
                    : 'vauls-me-glass-card text-[#08246E]'
                }`}
              >
                Products Catalog ({adminProducts.length})
              </button>
              <button
                type="button"
                onClick={() => setAdminSubTab('requests')}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold ${
                  adminSubTab === 'requests'
                    ? 'vauls-me-primary-pill text-white'
                    : 'vauls-me-glass-card text-[#08246E]'
                }`}
              >
                Redemption Requests ({adminRedemptions.length})
              </button>
            </div>

            {adminError && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800">
                {adminError}
              </div>
            )}

            {loadingAdmin && adminProducts.length === 0 ? (
              <div className="vauls-me-glass-card rounded-3xl p-10 text-center space-y-2">
                <Loader2 className="w-7 h-7 text-[#1D4ED8] animate-spin mx-auto" />
                <p className="text-xs text-slate-600">Verifying admin privileges &amp; loading catalog...</p>
              </div>
            ) : adminSubTab === 'products' ? (
              <div className="space-y-3">
                <div className="vauls-me-glass-card rounded-2xl flex items-center gap-2 px-3.5 min-h-[42px] max-w-sm">
                  <Search className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <input
                    type="text"
                    value={adminProductSearch}
                    onChange={(e) => setAdminProductSearch(e.target.value)}
                    placeholder="Filter catalog products..."
                    className="w-full bg-transparent text-xs text-[#08246E] placeholder:text-slate-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredAdminProducts.map((p) => (
                    <div
                      key={p.productId}
                      className={`vauls-me-glass-card rounded-2xl p-3.5 flex items-center gap-3.5 ${
                        p.enabled ? '' : 'opacity-75'
                      }`}
                    >
                      <div className="w-14 h-16 rounded-xl bg-[#F0F7FF] border border-blue-200 p-1 flex items-center justify-center shrink-0">
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="max-h-full w-auto object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase text-[#1D4ED8]">
                            #{p.sortOrder} · {p.brand}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                              p.enabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {p.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                        <p className="text-sm font-extrabold text-[#08246E] truncate">{p.name}</p>
                        <p className="text-[11px] font-mono-num text-amber-700 font-bold">
                          {formatPhpWhole(p.priceCents)} ·{' '}
                          <span className={p.stock > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                            Stock: {p.stock}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p)}
                          className="min-h-[34px] px-3 rounded-lg vauls-me-primary-pill text-xs font-bold text-white inline-flex items-center justify-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickToggleEnabled(p)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-semibold text-[#08246E] inline-flex items-center justify-center gap-1"
                        >
                          {p.enabled ? (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" />
                              <span>Show</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Status filter row */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      'all',
                      'pending',
                      'approved',
                      'processing',
                      'shipped',
                      'in_transit',
                      'delivered',
                      'rejected',
                      'cancelled',
                    ] as const
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setAdminStatusFilter(st)}
                      className={`min-h-[34px] px-3 rounded-full text-[11px] font-bold capitalize whitespace-nowrap shrink-0 ${
                        adminStatusFilter === st
                          ? 'vauls-me-primary-pill text-white'
                          : 'vauls-me-glass-card text-[#08246E]'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                {filteredAdminRedemptions.length === 0 ? (
                  <div className="vauls-me-glass-card rounded-2xl p-8 text-center text-xs text-slate-600">
                    No smartphone redemption requests match this filter yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredAdminRedemptions.map((req) => {
                      const statusInfo = STATUS_STYLE_MAP[req.status] || STATUS_STYLE_MAP.pending;
                      const isTerminal = req.status === 'delivered' || req.status === 'rejected';
                      const draft = statusDrafts[req.redemptionId] || {
                        status: req.status,
                        trackingNumber: req.trackingNumber || '',
                        adminNote: req.adminNote || '',
                      };

                      return (
                        <div
                          key={req.redemptionId}
                          className="vauls-me-glass-card rounded-2xl p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <img
                                src={req.productImageUrl}
                                alt={req.productName}
                                referrerPolicy="no-referrer"
                                className="w-12 h-14 object-contain rounded-lg bg-[#F0F7FF] p-1 border border-blue-200 shrink-0"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-extrabold text-[#08246E]">
                                    {req.productName}
                                  </p>
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase ${statusInfo.badgeClass}`}
                                  >
                                    {statusInfo.label}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600">
                                  @{req.username} ({req.userEmail}) ·{' '}
                                  <span className="font-mono-num text-[#1D4ED8] font-bold">
                                    {req.referenceNumber}
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {formatDateTime(req.createdAt)} · Recipient:{' '}
                                  {req.recipientName || '—'} · Phone: {req.contactPhone || '—'}
                                </p>
                                {req.shippingAddress && (
                                  <p className="text-[11px] text-slate-600">
                                    Address: {req.shippingAddress}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="font-mono-num text-lg font-black text-amber-700 shrink-0">
                              {req.amountCents === 0 ? 'FREE · ₱0' : formatPhpWhole(req.amountCents)}
                            </span>
                          </div>

                          {isTerminal ? (
                            <p className="text-[11px] text-slate-600 bg-[#F0F7FF] rounded-xl px-3 py-2 border border-blue-200">
                              Finalized ({req.status.toUpperCase()}).
                              {req.trackingNumber ? ` Tracking: ${req.trackingNumber}.` : ''}
                              {req.adminNote ? ` Note: ${req.adminNote}` : ''}
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-blue-200/80">
                              <select
                                value={draft.status}
                                onChange={(e) =>
                                  setStatusDrafts((prev) => ({
                                    ...prev,
                                    [req.redemptionId]: {
                                      ...draft,
                                      status: e.target.value as ShopRedemptionStatus,
                                    },
                                  }))
                                }
                                className="sm:col-span-3 min-h-[40px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs font-bold text-[#08246E]"
                              >
                                {REDEMPTION_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={draft.trackingNumber}
                                onChange={(e) =>
                                  setStatusDrafts((prev) => ({
                                    ...prev,
                                    [req.redemptionId]: {
                                      ...draft,
                                      trackingNumber: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Tracking # (optional)"
                                className="sm:col-span-3 min-h-[40px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs font-mono-num text-[#08246E]"
                              />
                              <input
                                type="text"
                                value={draft.adminNote}
                                onChange={(e) =>
                                  setStatusDrafts((prev) => ({
                                    ...prev,
                                    [req.redemptionId]: {
                                      ...draft,
                                      adminNote: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Admin note to user..."
                                className="sm:col-span-4 min-h-[40px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs text-[#08246E]"
                              />
                              <button
                                type="button"
                                disabled={updatingRedemptionId === req.redemptionId}
                                onClick={() => void handleAdminUpdateRedemption(req)}
                                className="sm:col-span-2 min-h-[40px] px-3 rounded-xl vauls-me-primary-pill text-xs font-extrabold text-white flex items-center justify-center"
                              >
                                {updatingRedemptionId === req.redemptionId ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  'Save'
                                )}
                              </button>
                              {(draft.status === 'rejected' || draft.status === 'cancelled') && (
                                <p className="sm:col-span-12 text-[11px] text-amber-700 font-semibold">
                                  {req.amountCents > 0
                                    ? `Selecting ${draft.status} will refund ${formatPhpWhole(
                                        req.amountCents
                                      )} back to @${req.username}'s wallet and restore +1 unit to stock.`
                                    : `Free Cellphone Giveaway order (₱0): updating to ${draft.status} requires no wallet cash refund and restores +1 stock unit.`}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ==================================================================
            MODAL A: INSUFFICIENT BALANCE
           ================================================================== */}
        {insufficientModal && (
          <div
            className="fixed inset-0 z-50 bg-[#04123D]/70 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Insufficient Balance"
          >
            <div className="vauls-me-glass-card w-full max-w-md rounded-3xl p-6 space-y-5 text-center relative">
              <button
                type="button"
                onClick={() => setInsufficientModal(null)}
                aria-label="Close modal"
                className="absolute top-3.5 right-3.5 w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8] hover:bg-blue-100"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="w-16 h-16 rounded-2xl bg-blue-100 border border-blue-200 flex items-center justify-center mx-auto">
                <GlowingBlueWalletIcon className="w-10 h-10" />
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-xl sm:text-2xl font-black tracking-wide text-[#08246E] uppercase">
                  INSUFFICIENT BALANCE
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Your current balance is not enough to redeem this smartphone.
                </p>
              </div>

              {/* Selected Device Strip */}
              <div className="rounded-2xl bg-[#F0F7FF] border border-blue-200 p-3 flex items-center gap-3 text-left">
                <img
                  src={insufficientModal.product.imageUrl}
                  alt={insufficientModal.product.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-14 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                    {insufficientModal.product.brand}
                  </p>
                  <p className="text-sm font-extrabold text-[#08246E] truncate">
                    {insufficientModal.product.name}
                  </p>
                </div>
              </div>

              {/* Required / Available / Remaining Breakdown */}
              <div className="rounded-2xl bg-[#F0F7FF] border border-blue-200 divide-y divide-blue-200/70 text-sm">
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">Required:</span>
                  <span className="font-mono-num font-black text-amber-700 text-base">
                    {formatPhpWhole(insufficientModal.requiredCents)}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">Available:</span>
                  <span className="font-mono-num font-extrabold text-[#08246E]">
                    {formatPhp(insufficientModal.availableCents)}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between bg-blue-50/70 rounded-b-2xl">
                  <span className="text-[#08246E] font-bold">Remaining:</span>
                  <span className="font-mono-num font-black text-[#1D4ED8] text-base">
                    {formatPhp(insufficientModal.remainingCents)}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-600">
                No balance was deducted from your wallet. Keep earning via Daily Bonus, Daily Spin,
                and Tasks!
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setInsufficientModal(null);
                    setActiveView(AppView.TASKS);
                  }}
                  className="min-h-[46px] rounded-2xl bg-white hover:bg-blue-50 border border-blue-200 text-xs font-extrabold text-[#08246E]"
                >
                  Earn Balance
                </button>
                <button
                  type="button"
                  onClick={() => setInsufficientModal(null)}
                  className="vauls-me-primary-pill min-h-[46px] rounded-2xl text-xs font-black uppercase tracking-wider text-white"
                >
                  CLOSE
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================
            MODAL B: CONFIRM REDEMPTION MODAL (SUFFICIENT BALANCE)
           ================================================================== */}
        {confirmProduct && (
          <div
            className="fixed inset-0 z-50 bg-[#04123D]/84 flex items-end sm:items-center justify-center p-0 sm:p-4 gb-smooth-fade"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Smartphone Redemption"
          >
            <div className="vauls-me-glass-card w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 gb-spring-modal">
              <div className="flex items-center justify-between border-b border-blue-200/80 pb-3.5">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-black text-[#08246E] uppercase tracking-wide">
                    Confirm Redemption
                  </h3>
                  <p className="text-xs text-slate-600">
                    Review your smartphone and delivery details before confirming.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submittingRedeem}
                  onClick={() => setConfirmProduct(null)}
                  aria-label="Close confirmation"
                  className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8] hover:bg-blue-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Product Spotlight */}
              <div className="rounded-2xl bg-[#F0F7FF] border border-blue-200 p-4 flex items-center gap-4">
                <div className="bg-white w-24 h-28 rounded-xl flex items-center justify-center p-2 shrink-0 border border-blue-200">
                  <img
                    src={confirmProduct.imageUrl}
                    alt={confirmProduct.name}
                    referrerPolicy="no-referrer"
                    className="max-h-full w-auto object-contain"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <BrandWordmark brand={confirmProduct.brand} />
                  <h4 className="font-display text-base sm:text-lg font-extrabold text-[#08246E] leading-tight">
                    {confirmProduct.name}
                  </h4>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {confirmProduct.specs}
                  </p>
                  <p className="font-mono-num text-xl font-black text-amber-700 pt-0.5">
                    {formatPhpWhole(confirmProduct.priceCents)}
                  </p>
                </div>
              </div>

              {/* Balance Deduction Summary */}
              <div className="rounded-2xl bg-[#F0F7FF] border border-blue-200 divide-y divide-blue-200/70 text-xs sm:text-sm">
                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">Your Current Balance</span>
                  <span className="font-mono-num font-bold text-[#08246E]">
                    {formatPhp(availableCents)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">Required Balance</span>
                  <span className="font-mono-num font-black text-amber-700">
                    - {formatPhpWhole(confirmProduct.priceCents)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between bg-emerald-50 rounded-b-2xl">
                  <span className="text-emerald-800 font-bold">Balance After Redemption</span>
                  <span className="font-mono-num font-black text-emerald-700">
                    {formatPhp(Math.max(0, availableCents - confirmProduct.priceCents))}
                  </span>
                </div>
              </div>

              {/* Delivery Info Form */}
              <form onSubmit={(e) => void handleConfirmRedemption(e)} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#08246E] mb-1">
                      <User className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>Recipient Full Name *</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="Juan Dela Cruz"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#08246E] mb-1">
                      <Phone className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>Contact Phone *</span>
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={40}
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="09XX XXX XXXX"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm font-mono-num text-[#08246E] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#08246E] mb-1">
                    <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Complete Shipping Address *</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={280}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="House No., Street, Barangay, City/Municipality, Province, Postal Code"
                    className="w-full p-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={submittingRedeem}
                    onClick={() => setConfirmProduct(null)}
                    className="min-h-[48px] px-4 rounded-2xl bg-white border border-blue-200 text-xs font-bold text-[#08246E] hover:bg-blue-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingRedeem}
                    className="vauls-me-primary-pill flex-1 min-h-[48px] rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wider text-white inline-flex items-center justify-center gap-2"
                  >
                    {submittingRedeem ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Processing Securely...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>CONFIRM REDEMPTION</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ==================================================================
            MODAL C: CELEBRATORY SUCCESSFUL REDEMPTION MODAL
           ================================================================== */}
        {successRedemption && (
          <div
            className="fixed inset-0 z-50 bg-[#04123D]/84 flex items-center justify-center p-4 gb-smooth-fade"
            role="dialog"
            aria-modal="true"
            aria-label="Redemption Successful"
          >
            <div className="vauls-me-glass-card relative w-full max-w-md rounded-3xl p-6 text-center space-y-5 overflow-hidden gb-spring-modal">
              <div className="relative z-10 flex flex-col items-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-amber-100 border-2 border-amber-400 text-amber-700 flex items-center justify-center">
                  <Sparkles className="w-8 h-8" />
                </div>

                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-black text-[#08246E] uppercase tracking-wide">
                    Redemption Successful!
                  </h3>
                  <p className="text-xs text-slate-600">
                    Your smartphone order has been reserved and logged securely.
                  </p>
                </div>

                <div className="w-full rounded-2xl bg-[#F0F7FF] border border-blue-200 p-3.5 flex items-center gap-3.5 text-left">
                  <img
                    src={successRedemption.productImageUrl}
                    alt={successRedemption.productName}
                    referrerPolicy="no-referrer"
                    className="w-14 h-16 object-contain shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase text-[#1D4ED8]">
                      {successRedemption.productBrand}
                    </p>
                    <p className="text-sm font-extrabold text-[#08246E] truncate">
                      {successRedemption.productName}
                    </p>
                    <p className="font-mono-num text-base font-black text-amber-700">
                      {successRedemption.amountCents === 0
                        ? '₱0 Giveaway Order · Free Shipping'
                        : `${formatPhpWhole(successRedemption.amountCents)} Deducted`}
                    </p>
                    {successRedemption.estimatedDeliveryLabel && (
                      <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                        Estimated Delivery: {successRedemption.estimatedDeliveryLabel}
                      </p>
                    )}
                  </div>
                </div>

                <div className="w-full rounded-2xl bg-[#F0F7FF] border border-blue-200 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Reference Number</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(successRedemption.referenceNumber, 'Reference Number')
                      }
                      className="font-mono-num font-black text-[#1D4ED8] hover:text-blue-800 inline-flex items-center gap-1.5"
                    >
                      <span>{successRedemption.referenceNumber}</span>
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Order Status</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 font-extrabold uppercase text-[10px]">
                      {successRedemption.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 w-full pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSuccessRedemption(null);
                      setActiveTab('redemptions');
                    }}
                    className="min-h-[46px] rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wide"
                  >
                    My Redemptions
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuccessRedemption(null)}
                    className="vauls-me-primary-pill min-h-[46px] rounded-2xl text-xs font-black uppercase tracking-wide text-white"
                  >
                    Continue
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================
            MODAL D: ADMIN ADD / EDIT SMARTPHONE MODAL
           ================================================================== */}
        {editorOpen && isAdmin && (
          <div
            className="fixed inset-0 z-50 bg-[#04123D]/84 flex items-end sm:items-center justify-center p-0 sm:p-4 gb-smooth-fade"
            role="dialog"
            aria-modal="true"
            aria-label="Edit Smartphone Product"
          >
            <div className="vauls-me-glass-card w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 gb-spring-modal">
              <div className="flex items-center justify-between border-b border-blue-200/80 pb-3.5">
                <h3 className="font-display text-lg font-black text-[#08246E]">
                  {editorDraft.productId ? 'Edit Smartphone Product' : 'Add New Smartphone'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#1D4ED8] hover:bg-blue-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSaveAdminProduct(e)} className="space-y-3.5">
                {/* Image Preview + Upload Replacement */}
                <div className="rounded-2xl bg-[#F0F7FF] border border-blue-200 p-3.5 flex items-center gap-4">
                  <div className="w-20 h-24 rounded-xl bg-white border border-blue-200 p-1.5 flex items-center justify-center shrink-0">
                    {editorDraft.imageUrl ? (
                      <img
                        src={editorDraft.imageUrl}
                        alt="Product preview"
                        referrerPolicy="no-referrer"
                        className="max-h-full w-auto object-contain"
                      />
                    ) : (
                      <ShoppingBag className="w-7 h-7 text-[#1D4ED8]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <label className="min-h-[38px] cursor-pointer inline-flex items-center gap-1.5 px-3.5 rounded-xl vauls-me-primary-pill text-xs font-bold text-white">
                      {uploadingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingImage ? 'Compressing...' : 'Upload / Replace Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleAdminImageUpload(e)}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={editorDraft.imageUrl}
                      onChange={(e) =>
                        setEditorDraft((prev) => ({ ...prev, imageUrl: e.target.value }))
                      }
                      placeholder="/assets/shop/..."
                      className="w-full min-h-[34px] px-2.5 rounded-lg bg-white border border-blue-200 text-[11px] font-mono-num text-[#08246E]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#08246E] mb-1">
                      Model Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={editorDraft.name}
                      onChange={(e) =>
                        setEditorDraft((prev) => ({ ...prev, name: e.target.value }))
                      }
                      placeholder="Samsung Galaxy A55 5G"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#08246E] mb-1">
                      Brand *
                    </label>
                    <select
                      value={editorDraft.brand}
                      onChange={(e) =>
                        setEditorDraft((prev) => ({
                          ...prev,
                          brand: e.target.value,
                          category: e.target.value,
                        }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm text-[#08246E]"
                    >
                      <option value="Samsung">Samsung</option>
                      <option value="realme">realme</option>
                      <option value="Xiaomi">Xiaomi</option>
                      <option value="POCO">POCO</option>
                      <option value="Infinix">Infinix</option>
                      <option value="TECNO">TECNO</option>
                      <option value="OPPO">OPPO</option>
                      <option value="vivo">vivo</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#08246E] mb-1">
                      Price (₱ PHP) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max="999999"
                      step="1"
                      value={editorDraft.pricePhp}
                      onChange={(e) =>
                        setEditorDraft((prev) => ({ ...prev, pricePhp: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm font-mono-num text-amber-700 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#08246E] mb-1">
                      Stock Qty *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      max="10000"
                      step="1"
                      value={editorDraft.stock}
                      onChange={(e) =>
                        setEditorDraft((prev) => ({ ...prev, stock: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm font-mono-num text-[#08246E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#08246E] mb-1">
                      Order #
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="999"
                      value={editorDraft.sortOrder}
                      onChange={(e) =>
                        setEditorDraft((prev) => ({
                          ...prev,
                          sortOrder: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs sm:text-sm font-mono-num text-[#08246E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">
                    Series Label
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={editorDraft.seriesLabel}
                    onChange={(e) =>
                      setEditorDraft((prev) => ({ ...prev, seriesLabel: e.target.value }))
                    }
                    placeholder="Samsung Galaxy A Series"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs text-[#08246E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#08246E] mb-1">
                    Short Specifications *
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={280}
                    value={editorDraft.specs}
                    onChange={(e) =>
                      setEditorDraft((prev) => ({ ...prev, specs: e.target.value }))
                    }
                    placeholder='6.6" Super AMOLED 120Hz · 8GB RAM · 256GB · 50MP OIS'
                    className="w-full p-3 rounded-xl bg-[#F0F7FF] border border-blue-200 text-xs text-[#08246E]"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#08246E] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={editorDraft.enabled}
                    onChange={(e) =>
                      setEditorDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="accent-blue-600 w-4 h-4"
                  />
                  <span>Enabled &amp; visible in Smartphone Shop</span>
                </label>

                <button
                  type="submit"
                  disabled={savingProduct || uploadingImage}
                  className="vauls-me-primary-pill w-full min-h-[46px] rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wider text-white inline-flex items-center justify-center gap-2"
                >
                  {savingProduct ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Product...</span>
                    </>
                  ) : (
                    <span>Save Smartphone Product</span>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
