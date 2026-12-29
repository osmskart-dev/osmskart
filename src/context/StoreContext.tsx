import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest } from '../lib/api';
import type {
  Banner,
  Brand,
  CartItem,
  Category,
  IntegrationStatus,
  Product,
  PublicStorefrontBootstrap,
  StoreSettings,
  User,
} from '../types';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'OSMSKART',
  tagline: 'Curated tech, home essentials, and everyday carry.',
  supportEmail: 'osmskart@gmail.com',
  supportPhone: '+91 80 4120 9800',
  businessAddress: '42 Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038, India',
  gstNumber: '29AABCO1234F1Z5',
  currency: 'INR',
  gstRatePercent: 18,
  shippingFee: 149,
  freeShippingThreshold: 2999,
  estimatedDeliveryDays: 4,
  serviceablePincodesPrefix: [],
  codEnabled: true,
  codMaxAmount: 25000,
  razorpayEnabled: true,
  emailNotificationsEnabled: true,
  smsNotificationsEnabled: false,
  whatsappNotificationsEnabled: false,
  socialLinks: {
    instagram: '',
    twitter: '',
    facebook: 'https://www.facebook.com/p/Orignal-Tiger-King-Cream-100064026133387/',
    youtube: '',
  },
};

const GUEST_CART_KEY = 'osmskart_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'osmskart_guest_wishlist_v1';
const RECENTLY_VIEWED_KEY = 'osmskart_recently_viewed_v1';

interface StoreContextValue {
  // SPA navigation
  path: string;
  searchParams: URLSearchParams;
  navigate: (to: string) => void;

  // Storefront bootstrap
  settings: StoreSettings;
  categories: Category[];
  brands: Brand[];
  banners: Banner[];
  integrations: IntegrationStatus | null;
  refreshBootstrap: () => Promise<void>;

  // Customer auth (Bearer token strictly held in React memory)
  user: User | null;
  customerToken: string | null;
  setCustomerSession: (token: string, user: User, serverCart?: CartItem[]) => void;
  updateUserLocal: (user: User) => void;
  logoutCustomer: () => void;

  // Admin auth (Bearer token strictly held in React memory)
  adminToken: string | null;
  adminEmail: string | null;
  setAdminSession: (token: string, email: string) => void;
  logoutAdmin: () => void;

  // Cart
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (product: Product, options?: { variantId?: string; quantity?: number; openDrawer?: boolean }) => void;
  updateCartQty: (productId: string, variantId: string | undefined, quantity: number) => void;
  removeFromCart: (productId: string, variantId?: string) => void;
  clearCart: () => void;

  // Wishlist & recently viewed
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  recentlyViewed: string[];
  recordViewed: (productId: string) => void;

  // Toasts
  toasts: ToastMessage[];
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [locationUrl, setLocationUrl] = useState<string>(() => window.location.pathname + window.location.search);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);

  // Auth tokens kept strictly in JS memory
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => readJsonStorage<CartItem[]>(GUEST_CART_KEY, []));
  const [guestWishlist, setGuestWishlist] = useState<string[]>(() =>
    readJsonStorage<string[]>(GUEST_WISHLIST_KEY, [])
  );
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() =>
    readJsonStorage<string[]>(RECENTLY_VIEWED_KEY, [])
  );
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((to: string) => {
    if (to === window.location.pathname + window.location.search) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', to);
    setLocationUrl(to);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setLocationUrl(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<PublicStorefrontBootstrap>('/api/storefront/bootstrap');
      setSettings(data.settings);
      setCategories(data.categories);
      setBrands(data.brands);
      setBanners(data.banners);
      setIntegrations(data.integrations);
    } catch {
      // Keep defaults if backend unavailable transiently
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  // Persist guest cart in localStorage (non-sensitive shopping items only)
  useEffect(() => {
    if (!customerToken) {
      try {
        window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
      } catch {
        // Ignore quota errors
      }
    }
  }, [cart, customerToken]);

  const syncCartToServer = useCallback(
    (nextCart: CartItem[], tokenOverride?: string | null) => {
      const tok = tokenOverride !== undefined ? tokenOverride : customerToken;
      if (!tok) return;
      void apiRequest('/api/account/cart', {
        method: 'PUT',
        token: tok,
        body: { items: nextCart },
      }).catch(() => {});
    },
    [customerToken]
  );

  const setCustomerSession = useCallback(
    (token: string, nextUser: User, serverCart?: CartItem[]) => {
      setCustomerToken(token);
      setUser(nextUser);
      if (serverCart && serverCart.length > 0 && cart.length === 0) {
        setCart(serverCart);
      } else if (cart.length > 0) {
        const merged = [...cart];
        if (serverCart) {
          for (const sc of serverCart) {
            const exists = merged.find(
              (m) => m.productId === sc.productId && m.variantId === sc.variantId
            );
            if (!exists) merged.push(sc);
          }
        }
        setCart(merged);
        void apiRequest('/api/account/cart', {
          method: 'PUT',
          token,
          body: { items: merged },
        }).catch(() => {});
      } else {
        setCart(serverCart || []);
      }
    },
    [cart]
  );

  const updateUserLocal = useCallback((nextUser: User) => {
    setUser(nextUser);
  }, []);

  const logoutCustomer = useCallback(() => {
    setCustomerToken(null);
    setUser(null);
    notify('Signed out of your account.', 'info');
  }, [notify]);

  const setAdminSession = useCallback((token: string, email: string) => {
    setAdminToken(token);
    setAdminEmail(email);
  }, []);

  const logoutAdmin = useCallback(() => {
    setAdminToken(null);
    setAdminEmail(null);
    notify('Signed out of Admin Console.', 'info');
  }, [notify]);

  const addToCart = useCallback(
    (product: Product, options?: { variantId?: string; quantity?: number; openDrawer?: boolean }) => {
      const variant = options?.variantId
        ? product.variants.find((v) => v.id === options.variantId)
        : product.variants[0];
      const available = variant ? variant.stock : product.stock;
      if (available <= 0) {
        notify(`${product.name} is currently out of stock.`, 'error');
        return;
      }
      const qtyToAdd = Math.max(1, options?.quantity || 1);
      const unitPrice = product.sellingPrice + (variant?.priceDelta || 0);
      const regularPrice = product.regularPrice + (variant?.priceDelta || 0);

      setCart((prev) => {
        const idx = prev.findIndex(
          (item) => item.productId === product.id && item.variantId === variant?.id
        );
        let next: CartItem[];
        if (idx >= 0) {
          const newQty = Math.min(available, Math.min(25, prev[idx].quantity + qtyToAdd));
          next = prev.map((item, i) => (i === idx ? { ...item, quantity: newQty } : item));
        } else {
          next = [
            ...prev,
            {
              productId: product.id,
              variantId: variant?.id,
              variantLabel: variant?.name,
              quantity: Math.min(available, qtyToAdd),
              name: product.name,
              slug: product.slug,
              image: product.images[0] || '',
              sku: variant?.sku || product.sku,
              unitPrice,
              regularPrice,
            },
          ];
        }
        syncCartToServer(next);
        return next;
      });
      notify(`Added ${product.name} to your cart.`);
      if (options?.openDrawer !== false) setCartDrawerOpen(true);
    },
    [notify, syncCartToServer]
  );

  const updateCartQty = useCallback(
    (productId: string, variantId: string | undefined, quantity: number) => {
      setCart((prev) => {
        const next =
          quantity <= 0
            ? prev.filter((item) => !(item.productId === productId && item.variantId === variantId))
            : prev.map((item) =>
                item.productId === productId && item.variantId === variantId
                  ? { ...item, quantity: Math.min(25, quantity) }
                  : item
              );
        syncCartToServer(next);
        return next;
      });
    },
    [syncCartToServer]
  );

  const removeFromCart = useCallback(
    (productId: string, variantId?: string) => {
      setCart((prev) => {
        const next = prev.filter(
          (item) => !(item.productId === productId && item.variantId === variantId)
        );
        syncCartToServer(next);
        return next;
      });
    },
    [syncCartToServer]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    syncCartToServer([]);
    try {
      window.localStorage.removeItem(GUEST_CART_KEY);
    } catch {
      // ignore
    }
  }, [syncCartToServer]);

  const wishlist = user ? user.wishlist : guestWishlist;

  const toggleWishlist = useCallback(
    (productId: string) => {
      const exists = wishlist.includes(productId);
      const next = exists ? wishlist.filter((id) => id !== productId) : [...wishlist, productId];
      if (user && customerToken) {
        setUser({ ...user, wishlist: next });
        void apiRequest('/api/account/wishlist', {
          method: 'PUT',
          token: customerToken,
          body: { wishlist: next },
        }).catch(() => {});
      } else {
        setGuestWishlist(next);
        try {
          window.localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      notify(exists ? 'Removed from wishlist.' : 'Saved to your wishlist.', 'info');
    },
    [customerToken, notify, user, wishlist]
  );

  const recordViewed = useCallback((productId: string) => {
    setRecentlyViewed((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try {
        window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const parsedUrl = useMemo(() => {
    const [p, qs = ''] = locationUrl.split('?');
    return { path: p || '/', searchParams: new URLSearchParams(qs) };
  }, [locationUrl]);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [cart]
  );

  const value: StoreContextValue = {
    path: parsedUrl.path,
    searchParams: parsedUrl.searchParams,
    navigate,
    settings,
    categories,
    brands,
    banners,
    integrations,
    refreshBootstrap,
    user,
    customerToken,
    setCustomerSession,
    updateUserLocal,
    logoutCustomer,
    adminToken,
    adminEmail,
    setAdminSession,
    logoutAdmin,
    cart,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    wishlist,
    toggleWishlist,
    recentlyViewed,
    recordViewed,
    toasts,
    notify,
    dismissToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
