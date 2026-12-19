import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  Plus,
  Minus,
  ArrowRightLeft,
  Search,
  ScanLine,
  Printer,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Store,
  QrCode,
  LogOut,
  Lock,
  Unlock,
  User,
  TrendingUp,
  FileText,
  Edit,
  Tag,
  Menu,
  X,
  Copy,
  Check,
  MessageCircle,
  ArrowLeft
} from 'lucide-react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  'https://qbzhxhaswtgfadjofngs.supabase.co',
  'sb_publishable_gWc0ITfGICxzsfJpAbRuog_TJ6mwvEU'
);

// Database <-> app field mapping
const rowToProduct = (r) => ({ id: r.id, barcode: r.barcode || '', name: r.name, tags: r.tags || '', price: Number(r.price), cost: Number(r.cost), godownStock: r.godown_stock, shopStock: r.shop_stock });
const productToRow = (p) => ({ id: p.id, barcode: p.barcode, name: p.name, tags: p.tags, price: p.price, cost: p.cost, godown_stock: p.godownStock, shop_stock: p.shopStock });
const rowToSale = (r) => ({ id: r.id, date: r.date, customer: r.customer, items: r.items || [], total: Number(r.total), profit: Number(r.profit) });
const newId = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 4).toUpperCase()}`;

// Helper to normalize comma-separated tags cleanly without duplicates
const normalizeTags = (tagString) => {
  if (!tagString) return '';
  const cleaned = tagString
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const seen = new Set();
  const unique = [];
  cleaned.forEach((tag) => {
    const lower = tag.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      unique.push(tag);
    }
  });
  return unique.join(', ');
};

export default function App() {
  // --- AUTHENTICATION STATES ---
  // Tier 1: Main CRM Login (om / om171025)
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginBusy, setLoginBusy] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Tier 2: Dashboard Login (om / om1805)
  const [isDashboardAuthenticated, setIsDashboardAuthenticated] = useState(false);
  const [dashUsername, setDashUsername] = useState('');
  const [dashPassword, setDashPassword] = useState('');
  const [dashError, setDashError] = useState('');

  // --- NAVIGATION STATE (POS is 1st & default) ---
  const [activeTab, setActiveTab] = useState('pos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // --- CORE DATA STATES ---
  const [inventory, setInventory] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [salesHistory, setSalesHistory] = useState([]);

  // Load everything from Supabase
  const loadAll = async () => {
    setDataLoading(true);
    const [p, c, sl] = await Promise.all([
      supabase.from('products').select('*').order('created_at'),
      supabase.from('customers').select('*').order('created_at'),
      supabase.from('sales').select('*').order('date', { ascending: false }).limit(5000)
    ]);
    setDataLoading(false);
    const err = p.error || c.error || sl.error;
    if (err) {
      showToast('Could not load data: ' + err.message);
      return;
    }
    setInventory(p.data.map(rowToProduct));
    setCustomers(c.data.map((r) => ({ id: r.id, name: r.name, phone: r.phone || '', tags: r.tags || '' })));
    setSalesHistory(sl.data.map(rowToSale));
  };

  // Keep the user signed in between visits
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setIsAuthenticated(true);
        loadAll();
      }
      setAuthChecking(false);
    });
  }, []);

  // Refresh data when coming back to this tab (picks up sales from other devices)
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const onFocus = () => loadAll();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isAuthenticated]);

  // Run a database call; show an error and reload if it fails
  const dbCall = async (promise) => {
    const { data, error } = await promise;
    if (error) {
      showToast('Save failed: ' + error.message);
      loadAll();
      return null;
    }
    return data ?? true;
  };

  // --- POS STATES ---
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posBarcode, setPosBarcode] = useState('');
  const [posSearchQuery, setPosSearchQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [posError, setPosError] = useState('');
  const [currentInvoice, setCurrentInvoice] = useState(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const barcodeInputRef = useRef(null);

  // --- SEARCH STATES ---
  const [inventorySearchQuery, setInventorySearchQuery] = useState('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState('');

  // --- MODAL & FEEDBACK STATES ---
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [purchaseForm, setPurchaseForm] = useState({ itemId: '', qty: '', cost: '' });
  const [transferForm, setTransferForm] = useState({ itemId: '', qty: '' });

  const [showProductModal, setShowProductModal] = useState(false);
  const [productForm, setProductForm] = useState({
    id: '',
    barcode: '',
    name: '',
    tags: '',
    price: '',
    cost: '',
    godownStock: '0',
    shopStock: '0'
  });

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerForm, setCustomerForm] = useState({ id: '', name: '', phone: '', tags: '' });

  // Custom Delete Confirmation Modal (replaces browser confirm)
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { type: 'product' | 'customer', id, name }

  const [toastMessage, setToastMessage] = useState('');
  const [copiedPhones, setCopiedPhones] = useState(false);

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? '' : prev));
    }, 3000);
  };

  // --- AUTH HANDLERS ---
  const handleMainLogin = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: loginUsername.trim(),
      password: loginPassword
    });
    setLoginBusy(false);
    if (error) {
      setLoginError('Invalid email or password. Please try again.');
      return;
    }
    setIsAuthenticated(true);
    setLoginError('');
    setLoginPassword('');
    setActiveTab('pos');
    loadAll();
  };

  const handleDashboardLogin = (e) => {
    e.preventDefault();
    if (dashUsername.trim().toLowerCase() === 'om' && dashPassword === 'om1805') {
      setIsDashboardAuthenticated(true);
      setDashError('');
      setDashUsername('');
      setDashPassword('');
    } else {
      setDashError('Invalid dashboard credentials.');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setInventory([]);
    setCustomers([]);
    setSalesHistory([]);
    setCart([]);
    setIsAuthenticated(false);
    setIsDashboardAuthenticated(false);
    setLoginUsername('');
    setLoginPassword('');
    setDashUsername('');
    setDashPassword('');
    setActiveTab('pos');
  };

  // --- DERIVED METRICS ---
  const metrics = useMemo(() => {
    let todaySales = 0;
    let todayProfit = 0;
    let totalRevenue = 0;
    let totalProfit = 0;
    let lowStockAlerts = 0;
    let totalShopStock = 0;
    let totalGodownStock = 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    salesHistory.forEach((sale) => {
      const saleDate = new Date(sale.date);
      totalRevenue += sale.total || 0;
      totalProfit += sale.profit || 0;
      if (saleDate >= today) {
        todaySales += sale.total || 0;
        todayProfit += sale.profit || 0;
      }
    });

    inventory.forEach((item) => {
      totalShopStock += item.shopStock;
      totalGodownStock += item.godownStock;
      if (item.shopStock <= 20 || item.shopStock + item.godownStock <= 100) {
        lowStockAlerts += 1;
      }
    });

    return {
      todaySales,
      todayProfit,
      totalRevenue,
      totalProfit,
      totalCustomers: customers.length,
      lowStockAlerts,
      totalShopStock,
      totalGodownStock
    };
  }, [inventory, salesHistory, customers.length]);

  // Extract popular flavor tags across customers for quick-filter chips
  const availableFlavorTags = useMemo(() => {
    const tagSet = new Set();
    customers.forEach((c) => {
      (c.tags || '')
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .forEach((t) => tagSet.add(t));
    });
    return Array.from(tagSet).slice(0, 8);
  }, [customers]);

  // Matched returning customer in POS
  const matchedPosCustomer = useMemo(() => {
    const phone = posCustomerPhone.trim();
    if (!phone) return null;
    return customers.find((c) => c.phone === phone) || null;
  }, [posCustomerPhone, customers]);

  // --- INVENTORY HANDLERS ---
  const handlePurchase = async (e) => {
    e.preventDefault();
    const qty = parseInt(purchaseForm.qty, 10);
    if (!purchaseForm.itemId || isNaN(qty) || qty <= 0) return;
    const updatedCost = purchaseForm.cost !== '' ? Math.max(0, Number(purchaseForm.cost)) : null;

    const row = await dbCall(
      supabase.rpc('adjust_stock', {
        p_id: purchaseForm.itemId,
        p_godown_delta: qty,
        p_shop_delta: 0,
        p_cost: updatedCost !== null && !isNaN(updatedCost) ? updatedCost : null
      })
    );
    if (!row) return;
    const updated = rowToProduct(row);
    setInventory((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    setShowPurchaseModal(false);
    setPurchaseForm({ itemId: '', qty: '', cost: '' });
    showToast(`Added ${qty} units to Godown stock.`);
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    setTransferError('');
    const qty = parseInt(transferForm.qty, 10);
    if (!transferForm.itemId || isNaN(qty) || qty <= 0) {
      setTransferError('Please select a product and enter a valid quantity.');
      return;
    }

    const item = inventory.find((i) => i.id === transferForm.itemId);
    if (!item) {
      setTransferError('Selected product not found.');
      return;
    }
    if (item.godownStock < qty) {
      setTransferError(`Not enough stock in Godown! Only ${item.godownStock} units available.`);
      return;
    }

    const row = await dbCall(
      supabase.rpc('adjust_stock', {
        p_id: transferForm.itemId,
        p_godown_delta: -qty,
        p_shop_delta: qty,
        p_cost: null
      })
    );
    if (!row) return;
    const updated = rowToProduct(row);
    setInventory((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));

    setShowTransferModal(false);
    setTransferForm({ itemId: '', qty: '' });
    setTransferError('');
    showToast(`Transferred ${qty} units of ${item.name} to Shop.`);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    const parsedPrice = Math.max(0, Number(productForm.price) || 0);
    const parsedCost = Math.max(0, Number(productForm.cost) || 0);
    const parsedGodown = Math.max(0, parseInt(productForm.godownStock, 10) || 0);
    const parsedShop = Math.max(0, parseInt(productForm.shopStock, 10) || 0);
    const cleanedTags = normalizeTags(productForm.tags);

    const product = {
      id: productForm.id || newId('P'),
      name: productForm.name.trim(),
      barcode: productForm.barcode.trim(),
      tags: cleanedTags,
      price: parsedPrice,
      cost: parsedCost,
      godownStock: parsedGodown,
      shopStock: parsedShop
    };
    const ok = await dbCall(supabase.from('products').upsert(productToRow(product)));
    if (!ok) return;
    if (productForm.id) {
      setInventory((prev) => prev.map((i) => (i.id === product.id ? product : i)));
      showToast('Product updated successfully.');
    } else {
      setInventory((prev) => [...prev, product]);
      showToast('New product added to inventory.');
    }
    setShowProductModal(false);
  };

  // --- CUSTOMER HANDLERS ---
  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    const cleanedTags = normalizeTags(customerForm.tags);
    const customer = {
      id: customerForm.id || newId('C'),
      name: customerForm.name.trim(),
      phone: customerForm.phone.trim(),
      tags: cleanedTags
    };
    const ok = await dbCall(supabase.from('customers').upsert(customer));
    if (!ok) return;
    if (customerForm.id) {
      setCustomers((prev) => prev.map((c) => (c.id === customer.id ? customer : c)));
      showToast('Customer details updated.');
    } else {
      setCustomers((prev) => [...prev, customer]);
      showToast('New customer added.');
    }
    setShowCustomerModal(false);
  };

  const confirmDeleteAction = async () => {
    if (!deleteConfirm) return;
    const table = deleteConfirm.type === 'product' ? 'products' : 'customers';
    const ok = await dbCall(supabase.from(table).delete().eq('id', deleteConfirm.id));
    if (!ok) {
      setDeleteConfirm(null);
      return;
    }
    if (deleteConfirm.type === 'product') {
      setInventory((prev) => prev.filter((i) => i.id !== deleteConfirm.id));
      setCart((prev) => prev.filter((c) => c.id !== deleteConfirm.id));
      showToast(`Deleted product "${deleteConfirm.name}".`);
    } else if (deleteConfirm.type === 'customer') {
      setCustomers((prev) => prev.filter((c) => c.id !== deleteConfirm.id));
      showToast(`Deleted customer "${deleteConfirm.name}".`);
    }
    setDeleteConfirm(null);
  };

  // --- POS HANDLERS ---
  const handlePosPhoneChange = (value) => {
    const cleaned = value.replace(/[^0-9+\-\s]/g, '');
    setPosCustomerPhone(cleaned);
    const trimmed = cleaned.trim();
    if (trimmed.length >= 10) {
      const existing = customers.find((c) => c.phone === trimmed);
      if (existing) {
        setPosCustomerName(existing.name);
      }
    }
  };

  const addToCart = (item) => {
    setPosError('');
    if (item.shopStock <= 0) {
      setPosError(
        `"${item.name}" is out of Shop Stock.${
          item.godownStock > 0
            ? ` (${item.godownStock} available in Godown — transfer to Shop first.)`
            : ''
        }`
      );
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        if (existing.qty >= item.shopStock) {
          setPosError(`Only ${item.shopStock} units of "${item.name}" available in Shop Stock.`);
          return prev;
        }
        return prev.map((c) => (c.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const updateCartQty = (id, delta) => {
    setPosError('');
    const invItem = inventory.find((i) => i.id === id);
    const maxStock = invItem ? invItem.shopStock : 0;

    setCart((prev) =>
      prev
        .map((c) => {
          if (c.id !== id) return c;
          const nextQty = c.qty + delta;
          if (nextQty > maxStock) {
            setPosError(`Only ${maxStock} units available in Shop Stock.`);
            return c;
          }
          return { ...c, qty: nextQty };
        })
        .filter((c) => c.qty > 0)
    );
  };

  const removeFromCart = (id) => {
    setCart((prev) => prev.filter((c) => c.id !== id));
    setPosError('');
  };

  const handleBarcodeSubmit = (e) => {
    e.preventDefault();
    setPosError('');
    const code = posBarcode.trim();
    if (!code) return;

    const item = inventory.find(
      (i) => i.barcode.toLowerCase() === code.toLowerCase()
    );

    if (!item) {
      setPosError(`No product found for barcode "${code}".`);
      setPosBarcode('');
      return;
    }

    addToCart(item);
    setPosBarcode('');
    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0 || checkoutBusy) return;

    let saleTotal = 0;
    let saleCost = 0;

    cart.forEach((cartItem) => {
      saleTotal += cartItem.price * cartItem.qty;
      saleCost += cartItem.cost * cartItem.qty;
    });

    // Sync Customer Data & Flavor Tags
    const trimmedPhone = posCustomerPhone.trim();
    const trimmedName = posCustomerName.trim();
    let currentCustomer = trimmedPhone
      ? customers.find((c) => c.phone === trimmedPhone)
      : null;

    const saleTags = cart
      .map((item) => item.tags)
      .filter(Boolean)
      .join(', ');

    if (!currentCustomer && trimmedPhone) {
      currentCustomer = {
        id: newId('C'),
        name: trimmedName || 'Walk-in Customer',
        phone: trimmedPhone,
        tags: normalizeTags(saleTags)
      };
    } else if (currentCustomer) {
      const mergedTags = normalizeTags(
        `${currentCustomer.tags || ''}, ${saleTags}`
      );
      const updatedCustomer = {
        ...currentCustomer,
        name: trimmedName || currentCustomer.name,
        tags: mergedTags
      };
      currentCustomer = updatedCustomer;
    } else {
      currentCustomer = {
        id: 'WALKIN',
        name: trimmedName || 'Walk-in Customer',
        phone: '',
        tags: ''
      };
    }

    const saleRecord = {
      id: newId('INV'),
      date: new Date().toISOString(),
      customer: currentCustomer,
      items: cart.map((c) => ({ ...c })),
      total: saleTotal,
      profit: saleTotal - saleCost
    };

    setCheckoutBusy(true);
    const ok = await dbCall(supabase.rpc('record_sale', { p_sale: saleRecord }));
    setCheckoutBusy(false);
    if (!ok) return;

    setInventory((prev) =>
      prev.map((item) => {
        const cartItem = cart.find((c) => c.id === item.id);
        return cartItem ? { ...item, shopStock: Math.max(0, item.shopStock - cartItem.qty) } : item;
      })
    );
    if (currentCustomer.id !== 'WALKIN') {
      const saved = currentCustomer;
      setCustomers((prev) =>
        prev.some((c) => c.id === saved.id) ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved]
      );
    }
    setSalesHistory((prev) => [saleRecord, ...prev]);
    setCurrentInvoice(saleRecord);

    // Clear POS for next customer
    setCart([]);
    setPosCustomerPhone('');
    setPosCustomerName('');
    setPosError('');
    showToast(`Sale ${saleRecord.id} saved!`);
    setActiveTab('invoice');
  };

  // --- RENDER: MAIN LOGIN SCREEN ---
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-300 font-sans">
        Loading...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 p-8 text-center">
            <div className="w-16 h-16 bg-amber-500 rounded-full flex items-center justify-center text-white mx-auto mb-4">
              <span className="text-3xl font-serif italic font-bold">Om</span>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-wide">Om Agarbatti CRM</h1>
            <p className="text-slate-300 text-sm mt-1">POS, Stock & Customer Management</p>
          </div>

          <form onSubmit={handleMainLogin} className="p-8 space-y-5">
            {loginError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center space-x-2">
                <AlertCircle size={18} className="shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Email</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Enter your email"
                  className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-600 outline-none text-gray-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-600 outline-none text-gray-800"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl shadow-lg transition-all text-base"
            >
              {loginBusy ? 'Signing in...' : 'Sign In to CRM'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- RENDER: POS ---
  const renderPOS = () => {
    const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const totalItemsCount = cart.reduce((sum, item) => sum + item.qty, 0);

    const filteredPosProducts = inventory.filter((item) => {
      const q = posSearchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        (item.tags && item.tags.toLowerCase().includes(q))
      );
    });

    return (
      <div className="flex flex-col lg:flex-row gap-6 lg:h-full">
        {/* Left Column: Customer Capture, Barcode Scanner & Quick-Tap Products */}
        <div className="flex-1 flex flex-col space-y-4 min-h-0">
          {/* Express Customer Capture */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <Users size={18} className="text-indigo-600" />
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                  Express Customer Entry
                </h3>
              </div>
              {matchedPosCustomer && (
                <span className="inline-flex items-center space-x-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold px-2.5 py-1 rounded-full">
                  <CheckCircle2 size={14} />
                  <span>Returning Buyer</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">
                  Mobile Number (Auto-fills returning customer)
                </label>
                <input
                  type="tel"
                  value={posCustomerPhone}
                  onChange={(e) => handlePosPhoneChange(e.target.value)}
                  placeholder="Enter 10-digit mobile number..."
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={posCustomerName}
                  onChange={(e) => setPosCustomerName(e.target.value)}
                  placeholder="Customer name (optional)"
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                />
              </div>
            </div>

            {matchedPosCustomer && matchedPosCustomer.tags && (
              <div className="mt-2.5 flex items-center flex-wrap gap-1.5 text-xs text-gray-600">
                <Tag size={13} className="text-indigo-500" />
                <span className="font-medium">Past Flavors:</span>
                {matchedPosCustomer.tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .map((tag, idx) => (
                    <span
                      key={`${tag}-${idx}`}
                      className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-medium"
                    >
                      {tag}
                    </span>
                  ))}
              </div>
            )}
          </div>

          {/* Rapid Barcode Scanner & Product Search */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 space-y-3">
            <form onSubmit={handleBarcodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <ScanLine
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-indigo-600"
                  size={20}
                />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  value={posBarcode}
                  onChange={(e) => setPosBarcode(e.target.value)}
                  placeholder="Scan or type Barcode & press Enter (e.g. 8901001)..."
                  className="w-full pl-11 pr-4 py-2.5 border-2 border-indigo-100 focus:border-indigo-600 rounded-lg outline-none text-sm font-medium"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-colors text-sm shrink-0"
              >
                Scan / Add
              </button>
            </form>

            {posError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2 rounded-lg text-sm flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{posError}</span>
                </div>
                <button
                  onClick={() => setPosError('')}
                  className="text-red-500 hover:text-red-700 p-0.5"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                size={16}
              />
              <input
                type="text"
                value={posSearchQuery}
                onChange={(e) => setPosSearchQuery(e.target.value)}
                placeholder="Quick search items by name or flavor (rose, mogra, chandan)..."
                className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>
          </div>

          {/* Quick-Tap Product Grid */}
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 pb-2">
              {filteredPosProducts.length === 0 ? (
                <div className="col-span-full bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-500 text-sm">
                  No matching products found.
                </div>
              ) : (
                filteredPosProducts.map((item) => {
                  const inCart = cart.find((c) => c.id === item.id);
                  const outOfShopStock = item.shopStock <= 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addToCart(item)}
                      className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between ${
                        outOfShopStock
                          ? 'bg-gray-50 border-gray-200 opacity-70 hover:border-red-300'
                          : inCart
                          ? 'bg-indigo-50/50 border-indigo-600 shadow-sm'
                          : 'bg-white border-gray-200 hover:border-indigo-600 hover:shadow-md'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-mono text-gray-400">
                            #{item.barcode}
                          </span>
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                              item.shopStock <= 0
                                ? 'bg-red-100 text-red-700'
                                : item.shopStock <= 15
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            Shop: {item.shopStock}
                          </span>
                        </div>
                        <h4 className="font-semibold text-gray-800 text-sm mt-1.5 leading-snug">
                          {item.name}
                        </h4>
                        {item.tags && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {item.tags
                              .split(',')
                              .map((t) => t.trim())
                              .filter(Boolean)
                              .slice(0, 3)
                              .map((tag, idx) => (
                                <span
                                  key={`${tag}-${idx}`}
                                  className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded"
                                >
                                  {tag}
                                </span>
                              ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between">
                        <span className="text-base font-bold text-gray-900">₹{item.price}</span>
                        {inCart ? (
                          <span className="text-xs font-bold bg-indigo-600 text-white px-2.5 py-1 rounded-lg">
                            In Bill: {inCart.qty}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-indigo-600">+ Add</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Bill / Cart */}
        <div className="w-full lg:w-96 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col shrink-0 overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-slate-50">
            <div className="flex items-center space-x-2">
              <ShoppingCart size={20} className="text-indigo-600" />
              <h3 className="font-bold text-gray-800">Current Bill</h3>
              <span className="text-xs font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                {totalItemsCount} items
              </span>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="text-xs text-red-600 hover:underline font-medium"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-56">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 py-12">
                <ScanLine size={42} className="mb-3 opacity-30" />
                <p className="text-sm font-medium text-gray-500">Bill is empty</p>
                <p className="text-xs text-gray-400 mt-1 text-center">
                  Scan a barcode or tap any product on the left to add items.
                </p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100 gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-800 text-sm truncate">{item.name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      ₹{item.price} × {item.qty} ={' '}
                      <span className="font-semibold text-gray-800">
                        ₹{(item.price * item.qty).toLocaleString()}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    <button
                      onClick={() => updateCartQty(item.id, -1)}
                      className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100"
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-7 text-center text-sm font-bold text-gray-800">
                      {item.qty}
                    </span>
                    <button
                      onClick={() => updateCartQty(item.id, 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100"
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      onClick={() => removeFromCart(item.id)}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg ml-1"
                      title="Remove item"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Bill Summary & Checkout */}
          <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-gray-500">
                <span>Customer</span>
                <span className="font-medium text-gray-800 truncate max-w-xs">
                  {posCustomerName || posCustomerPhone || 'Walk-in Customer'}
                </span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>Items Count</span>
                <span className="font-medium text-gray-800">{totalItemsCount}</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-gray-200">
                <span className="text-base font-bold text-gray-800">Grand Total</span>
                <span className="text-2xl font-extrabold text-indigo-600">
                  ₹{cartTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={cart.length === 0 || checkoutBusy}
              className={`w-full py-3.5 rounded-xl font-bold text-white flex items-center justify-center space-x-2 transition-all shadow-md ${
                cart.length === 0
                  ? 'bg-gray-300 cursor-not-allowed shadow-none'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <CheckCircle2 size={20} />
              <span>{checkoutBusy ? 'Saving sale...' : 'Complete Sale & Generate Invoice'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  // --- RENDER: INVENTORY (GODOWN + SHOP STOCK) ---
  const renderInventory = () => {
    const filteredInventory = inventory.filter((item) => {
      const q = inventorySearchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        (item.tags && item.tags.toLowerCase().includes(q))
      );
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Inventory & Stock Control</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              Manage wholesaler purchases (Godown) and move stock to Shop for billing.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full xl:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                size={18}
              />
              <input
                type="text"
                placeholder="Search product, barcode, flavor..."
                value={inventorySearchQuery}
                onChange={(e) => setInventorySearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setProductForm({
                    id: '',
                    barcode: '',
                    name: '',
                    tags: '',
                    price: '',
                    cost: '',
                    godownStock: '0',
                    shopStock: '0'
                  });
                  setShowProductModal(true);
                }}
                className="flex-1 sm:flex-none flex justify-center items-center space-x-1.5 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 transition-colors shadow-sm text-sm font-medium whitespace-nowrap"
              >
                <Plus size={17} />
                <span>New Product</span>
              </button>
              <button
                onClick={() => {
                  setPurchaseForm({ itemId: '', qty: '', cost: '' });
                  setShowPurchaseModal(true);
                }}
                className="flex-1 sm:flex-none flex justify-center items-center space-x-1.5 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm text-sm font-medium whitespace-nowrap"
              >
                <Plus size={17} />
                <span>Add Purchase</span>
              </button>
              <button
                onClick={() => {
                  setTransferError('');
                  setTransferForm({ itemId: '', qty: '' });
                  setShowTransferModal(true);
                }}
                className="flex-1 sm:flex-none flex justify-center items-center space-x-1.5 bg-amber-500 text-white px-4 py-2 rounded-lg hover:bg-amber-600 transition-colors shadow-sm text-sm font-medium whitespace-nowrap"
              >
                <ArrowRightLeft size={17} />
                <span>Transfer</span>
              </button>
            </div>
          </div>
        </div>

        {/* Inventory Table */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Barcode
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Product Name & Flavors
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">
                    Cost / Price
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-gray-500 text-center">
                    Godown Stock
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-gray-500 text-center">
                    Shop Stock
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-gray-500 text-center">
                    Total Stock
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-gray-500 text-center">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-10 text-center text-gray-500 text-sm">
                      No products match your search.
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((item) => {
                    const total = item.godownStock + item.shopStock;
                    const itemTags = (item.tags || '')
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean);

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-mono text-xs text-gray-600">
                          {item.barcode}
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-gray-800 text-sm">{item.name}</div>
                          {itemTags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {itemTags.map((tag, idx) => (
                                <span
                                  key={`${tag}-${idx}`}
                                  className="inline-block bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full px-2 py-0.5 text-xs"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="text-sm font-bold text-gray-800">₹{item.price}</div>
                          <div className="text-xs text-gray-400">Cost: ₹{item.cost}</div>
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold text-sm">
                            {item.godownStock}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg font-semibold text-sm ${
                              item.shopStock <= 15
                                ? 'bg-red-50 text-red-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {item.shopStock}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-center font-bold text-gray-800 text-sm">
                          {total}
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex justify-center items-center space-x-1.5">
                            <button
                              onClick={() => {
                                setTransferError('');
                                setTransferForm({ itemId: item.id, qty: '' });
                                setShowTransferModal(true);
                              }}
                              className="text-amber-600 hover:bg-amber-50 p-1.5 rounded-lg"
                              title="Transfer Godown to Shop"
                            >
                              <ArrowRightLeft size={16} />
                            </button>
                            <button
                              onClick={() => {
                                setProductForm({
                                  ...item,
                                  price: String(item.price),
                                  cost: String(item.cost),
                                  godownStock: String(item.godownStock),
                                  shopStock: String(item.shopStock)
                                });
                                setShowProductModal(true);
                              }}
                              className="text-blue-600 hover:bg-blue-50 p-1.5 rounded-lg"
                              title="Edit Product"
                            >
                              <Edit size={16} />
                            </button>
                            <button
                              onClick={() =>
                                setDeleteConfirm({
                                  type: 'product',
                                  id: item.id,
                                  name: item.name
                                })
                              }
                              className="text-red-600 hover:bg-red-50 p-1.5 rounded-lg"
                              title="Delete Product"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Purchase Modal (Wholesaler -> Godown) */}
        {showPurchaseModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-gray-800">
                  Add Stock Purchase (→ Godown)
                </h3>
                <button
                  onClick={() => setShowPurchaseModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handlePurchase} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Select Product
                  </label>
                  <select
                    required
                    value={purchaseForm.itemId}
                    onChange={(e) => {
                      const selected = inventory.find((i) => i.id === e.target.value);
                      setPurchaseForm({
                        ...purchaseForm,
                        itemId: e.target.value,
                        cost: selected ? String(selected.cost) : ''
                      });
                    }}
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- Choose Product --</option>
                    {inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Current Godown: {i.godownStock})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Purchased Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={purchaseForm.qty}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, qty: e.target.value })}
                    placeholder="Enter units purchased from wholesaler"
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Unit Cost Price (₹) — Optional update
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={purchaseForm.cost}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, cost: e.target.value })}
                    placeholder="Leave as-is or update wholesale cost"
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="pt-3 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowPurchaseModal(false)}
                    className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700"
                  >
                    Add to Godown
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Transfer Modal (Godown -> Shop) */}
        {showTransferModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-gray-800">
                  Transfer Stock (Godown → Shop)
                </h3>
                <button
                  onClick={() => {
                    setShowTransferModal(false);
                    setTransferError('');
                  }}
                  className="text-gray-400 hover:text-gray-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleTransfer} className="space-y-4">
                {transferError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2.5 rounded-lg text-sm flex items-center space-x-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{transferError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Select Product
                  </label>
                  <select
                    required
                    value={transferForm.itemId}
                    onChange={(e) => {
                      setTransferError('');
                      setTransferForm({ ...transferForm, itemId: e.target.value });
                    }}
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">-- Choose Product --</option>
                    {inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Godown: {i.godownStock} | Shop: {i.shopStock})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Quantity to Move to Shop
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={transferForm.qty}
                    onChange={(e) => {
                      setTransferError('');
                      setTransferForm({ ...transferForm, qty: e.target.value });
                    }}
                    placeholder="Enter units"
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <p className="text-xs text-gray-500">
                  * Stock will be deducted from Godown and added to Shop Stock for POS billing.
                </p>

                <div className="pt-3 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowTransferModal(false);
                      setTransferError('');
                    }}
                    className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-amber-500 text-white font-semibold rounded-lg hover:bg-amber-600"
                  >
                    Transfer Stock
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Product Add/Edit Modal */}
        {showProductModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-gray-800">
                  {productForm.id ? 'Edit Product' : 'Add New Product'}
                </h3>
                <button
                  onClick={() => setShowProductModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleSaveProduct} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="e.g. Om Royal Rose Agarbatti"
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Barcode
                    </label>
                    <input
                      type="text"
                      required
                      value={productForm.barcode}
                      onChange={(e) =>
                        setProductForm({ ...productForm, barcode: e.target.value })
                      }
                      placeholder="8901007"
                      className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Flavor / Tags
                    </label>
                    <input
                      type="text"
                      value={productForm.tags}
                      onChange={(e) => setProductForm({ ...productForm, tags: e.target.value })}
                      placeholder="e.g. rose, floral"
                      className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Selling Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={productForm.price}
                      onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Cost Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={productForm.cost}
                      onChange={(e) => setProductForm({ ...productForm, cost: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Godown Stock
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={productForm.godownStock}
                      onChange={(e) =>
                        setProductForm({ ...productForm, godownStock: e.target.value })
                      }
                      className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Shop Stock
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={productForm.shopStock}
                      onChange={(e) =>
                        setProductForm({ ...productForm, shopStock: e.target.value })
                      }
                      className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="pt-3 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowProductModal(false)}
                    className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700"
                  >
                    Save Product
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  };

  // --- RENDER: CUSTOMERS DIRECTORY (WITH FLAVOR SEARCH & MESSAGING) ---
  const renderCustomers = () => {
    const query = customerSearchQuery.trim().toLowerCase();
    const filteredCustomers = customers.filter(
      (c) =>
        !query ||
        c.name.toLowerCase().includes(query) ||
        c.phone.toLowerCase().includes(query) ||
        (c.tags && c.tags.toLowerCase().includes(query))
    );

    const handleCopyFilteredNumbers = () => {
      const phones = filteredCustomers
        .map((c) => c.phone)
        .filter(Boolean)
        .join(', ');
      if (!phones) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(phones).catch(() => {});
      }
      setCopiedPhones(true);
      showToast(`Copied ${filteredCustomers.length} phone number(s) for messaging.`);
      setTimeout(() => setCopiedPhones(false), 2000);
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Customers Directory</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              Search by flavor (e.g. &quot;rose&quot;) to target returning customers with offers.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full xl:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                size={18}
              />
              <input
                type="text"
                placeholder="Search name, phone, or flavor (e.g. rose)..."
                value={customerSearchQuery}
                onChange={(e) => setCustomerSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
              />
            </div>

            {filteredCustomers.length > 0 && (
              <button
                onClick={handleCopyFilteredNumbers}
                className="flex justify-center items-center space-x-2 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 transition-colors shadow-sm whitespace-nowrap text-sm font-medium"
                title="Copy filtered customer phone numbers for broadcast messaging"
              >
                {copiedPhones ? <Check size={16} /> : <Copy size={16} />}
                <span>
                  {copiedPhones ? 'Copied!' : `Copy Numbers (${filteredCustomers.length})`}
                </span>
              </button>
            )}

            <button
              onClick={() => {
                setCustomerForm({ id: '', name: '', phone: '', tags: '' });
                setShowCustomerModal(true);
              }}
              className="flex justify-center items-center space-x-1.5 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm whitespace-nowrap text-sm font-medium"
            >
              <Plus size={18} />
              <span>Add Customer</span>
            </button>
          </div>
        </div>

        {/* Quick Flavor Filter Chips */}
        {availableFlavorTags.length > 0 && (
          <div className="flex items-center flex-wrap gap-2">
            <span className="text-xs font-semibold text-gray-500 flex items-center space-x-1 mr-1">
              <Tag size={13} />
              <span>Quick Flavor Filter:</span>
            </span>
            <button
              onClick={() => setCustomerSearchQuery('')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                customerSearchQuery === ''
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              All ({customers.length})
            </button>
            {availableFlavorTags.map((flavor) => (
              <button
                key={flavor}
                onClick={() =>
                  setCustomerSearchQuery(
                    customerSearchQuery.toLowerCase() === flavor ? '' : flavor
                  )
                }
                className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors ${
                  customerSearchQuery.toLowerCase() === flavor
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border border-gray-200 text-gray-600 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {flavor}
              </button>
            ))}
          </div>
        )}

        {/* Customers Table */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Customer Name
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Mobile Number
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Flavor Preferences / Tags
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Lifetime Value
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-gray-500 text-sm">
                      No customers found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((customer) => {
                    const customerSales = salesHistory.filter(
                      (sale) => sale.customer && sale.customer.phone === customer.phone
                    );
                    const ltv = customerSales.reduce((sum, sale) => sum + sale.total, 0);

                    const cleanTags = (customer.tags || '')
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean);

                    const whatsappDigits = (customer.phone || '').replace(/\D/g, '');
                    const flavorMention = query
                      ? `our special ${customerSearchQuery} agarbatti`
                      : cleanTags[0]
                      ? `our fresh ${cleanTags[0]} agarbatti`
                      : 'your favorite fragrances';

                    const whatsappUrl = whatsappDigits
                      ? `https://wa.me/${
                          whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits
                        }?text=${encodeURIComponent(
                          `Namaste ${customer.name}, greetings from Om Agarbatti! Fresh stock of ${flavorMention} has just arrived at our shop.`
                        )}`
                      : '#';

                    return (
                      <tr
                        key={customer.id}
                        className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                      >
                        <td className="py-4 px-6">
                          <div className="font-semibold text-gray-800">{customer.name}</div>
                          <div className="text-xs text-gray-400">
                            {customerSales.length} order{customerSales.length === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-4 px-6 text-gray-700 font-mono text-sm">
                          {customer.phone}
                        </td>
                        <td className="py-4 px-6 text-sm">
                          {cleanTags.length === 0 ? (
                            <span className="text-xs text-gray-400 italic">No tags yet</span>
                          ) : (
                            cleanTags.map((tag, index) => (
                              <span
                                key={`${tag}-${index}`}
                                className="inline-block bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full px-2.5 py-0.5 text-xs mr-1.5 mb-1 font-medium"
                              >
                                {tag}
                              </span>
                            ))
                          )}
                        </td>
                        <td className="py-4 px-6 font-bold text-emerald-600">
                          ₹{ltv.toLocaleString()}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <div className="flex justify-end items-center space-x-1.5">
                            {whatsappDigits && (
                              <a
                                href={whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-600 hover:bg-emerald-50 p-2 rounded-lg"
                                title="Send WhatsApp Message"
                              >
                                <MessageCircle size={17} />
                              </a>
                            )}
                            <button
                              onClick={() => {
                                setCustomerForm(customer);
                                setShowCustomerModal(true);
                              }}
                              className="text-blue-600 hover:bg-blue-50 p-2 rounded-lg"
                              title="Edit Customer"
                            >
                              <Edit size={16} />
                            </button>
                            <button
                              onClick={() =>
                                setDeleteConfirm({
                                  type: 'customer',
                                  id: customer.id,
                                  name: customer.name
                                })
                              }
                              className="text-red-600 hover:bg-red-50 p-2 rounded-lg"
                              title="Delete Customer"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add/Edit Customer Modal */}
        {showCustomerModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-gray-800">
                  {customerForm.id ? 'Edit Customer' : 'Add New Customer'}
                </h3>
                <button
                  onClick={() => setShowCustomerModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleSaveCustomer} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customerForm.name}
                    onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })}
                    placeholder="Enter customer full name"
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerForm.phone}
                    onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                    placeholder="10-digit mobile number"
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Flavor Preferences / Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={customerForm.tags}
                    onChange={(e) => setCustomerForm({ ...customerForm, tags: e.target.value })}
                    placeholder="e.g. rose, mogra, wholesale"
                    className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="pt-3 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowCustomerModal(false)}
                    className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700"
                  >
                    Save Customer
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  };

  // --- RENDER: INVOICES LIST ---
  const renderInvoicesList = () => {
    const q = invoiceSearchQuery.trim().toLowerCase();
    const filteredSales = salesHistory.filter((sale) => {
      if (!q) return true;
      return (
        sale.id.toLowerCase().includes(q) ||
        (sale.customer?.name && sale.customer.name.toLowerCase().includes(q)) ||
        (sale.customer?.phone && sale.customer.phone.toLowerCase().includes(q)) ||
        sale.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Invoices & Sales History</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              View or reprint past thermal receipts for customers.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              size={18}
            />
            <input
              type="text"
              placeholder="Search Invoice ID, customer, phone..."
              value={invoiceSearchQuery}
              onChange={(e) => setInvoiceSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Customer
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Invoice ID
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Date & Time
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Items
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">
                    Total Bill
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredSales.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-gray-500 text-sm">
                      No invoices found.
                    </td>
                  </tr>
                ) : (
                  filteredSales.map((sale) => (
                    <tr
                      key={sale.id}
                      className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="font-semibold text-gray-800">
                          {sale.customer?.name || 'Walk-in Customer'}
                        </div>
                        {sale.customer?.phone && (
                          <div className="text-xs text-gray-500 font-mono">
                            {sale.customer.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6 font-mono text-sm font-semibold text-indigo-600">
                        {sale.id}
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-600">
                        {new Date(sale.date).toLocaleString()}
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-600">
                        {sale.items.reduce((sum, i) => sum + i.qty, 0)} units ({sale.items.length}{' '}
                        product{sale.items.length === 1 ? '' : 's'})
                      </td>
                      <td className="py-4 px-6 text-right font-bold text-gray-900">
                        ₹{sale.total.toLocaleString()}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <button
                          onClick={() => {
                            setCurrentInvoice(sale);
                            setActiveTab('invoice');
                          }}
                          className="inline-flex items-center space-x-1.5 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          <Printer size={15} />
                          <span>View / Print</span>
                        </button>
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
  };

  // --- RENDER: THERMAL INVOICE PREVIEW ---
  const renderInvoice = () => {
    if (!currentInvoice) {
      return (
        <div className="bg-white rounded-xl p-10 text-center border border-gray-200 max-w-md mx-auto">
          <FileText size={40} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-600 font-medium">No invoice selected.</p>
          <button
            onClick={() => setActiveTab('pos')}
            className="mt-4 px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold"
          >
            Go to POS
          </button>
        </div>
      );
    }

    return (
      <div className="max-w-lg mx-auto space-y-5">
        <div className="flex items-center justify-between print:hidden">
          <button
            onClick={() => setActiveTab('pos')}
            className="inline-flex items-center space-x-2 text-sm font-semibold text-gray-600 hover:text-gray-900 bg-white border border-gray-200 px-3.5 py-2 rounded-lg"
          >
            <ArrowLeft size={16} />
            <span>New Sale (POS)</span>
          </button>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveTab('invoices_list')}
              className="text-sm font-medium text-gray-600 hover:text-gray-900 bg-white border border-gray-200 px-3.5 py-2 rounded-lg"
            >
              All Invoices
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm"
            >
              <Printer size={16} />
              <span>Print Receipt</span>
            </button>
          </div>
        </div>

        {/* Thermal Receipt Card */}
        <div className="bg-white rounded-2xl shadow-md border border-gray-200 p-6 sm:p-8 font-mono text-gray-800">
          {/* Header with Logo */}
          <div className="text-center border-b-2 border-dashed border-gray-300 pb-5">
            <div className="w-14 h-14 bg-amber-500 rounded-full flex items-center justify-center text-white mx-auto mb-2.5 shadow">
              <span className="text-2xl font-serif italic font-bold">Om</span>
            </div>
            <h2 className="text-xl font-extrabold tracking-wide uppercase font-sans text-gray-900">
              OM AGARBATTI
            </h2>
            <p className="text-xs text-gray-500 font-sans mt-0.5">
              Pure Fragrances • Wholesale & Retail
            </p>
            <p className="text-xs text-gray-500 font-sans">TAX / RETAIL INVOICE</p>
          </div>

          {/* Invoice & Customer Info */}
          <div className="py-4 border-b border-dashed border-gray-300 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-gray-500">Invoice No:</span>
              <span className="font-bold">{currentInvoice.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Date:</span>
              <span>{new Date(currentInvoice.date).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Customer:</span>
              <span className="font-semibold">
                {currentInvoice.customer?.name || 'Walk-in Customer'}
              </span>
            </div>
            {currentInvoice.customer?.phone && (
              <div className="flex justify-between">
                <span className="text-gray-500">Mobile:</span>
                <span>{currentInvoice.customer.phone}</span>
              </div>
            )}
          </div>

          {/* Itemized List */}
          <div className="py-4 border-b-2 border-dashed border-gray-300">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th className="text-left pb-2 font-semibold">Item</th>
                  <th className="text-center pb-2 font-semibold">Qty</th>
                  <th className="text-right pb-2 font-semibold">Rate</th>
                  <th className="text-right pb-2 font-semibold">Amt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {currentInvoice.items.map((item, index) => (
                  <tr key={`${item.id}-${index}`}>
                    <td className="py-2 pr-2 font-sans font-medium text-gray-800">
                      {item.name}
                    </td>
                    <td className="py-2 text-center">{item.qty}</td>
                    <td className="py-2 text-right">₹{item.price}</td>
                    <td className="py-2 text-right font-semibold">
                      ₹{(item.price * item.qty).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="py-4 border-b border-dashed border-gray-300 flex justify-between items-center">
            <span className="text-sm font-bold uppercase">Grand Total</span>
            <span className="text-2xl font-extrabold text-gray-900">
              ₹{currentInvoice.total.toLocaleString()}
            </span>
          </div>

          {/* Payment QR Code Section */}
          <div className="pt-5 text-center space-y-2">
            <div className="inline-flex flex-col items-center p-3.5 bg-gray-50 border border-gray-200 rounded-xl">
              <QrCode size={88} className="text-gray-900" strokeWidth={1.5} />
              <span className="text-xs font-sans font-semibold text-gray-700 mt-1.5">
                Scan & Pay via UPI
              </span>
              <span className="text-xs text-gray-500">omagarbatti@upi</span>
            </div>
            <p className="text-xs font-sans text-gray-500 pt-2">
              Thank you for shopping with Om Agarbatti! Visit again.
            </p>
          </div>
        </div>
      </div>
    );
  };

  // --- RENDER: PASSWORD-PROTECTED DASHBOARD ---
  const renderDashboardProtected = () => {
    if (!isDashboardAuthenticated) {
      return (
        <div className="max-w-md mx-auto mt-8 sm:mt-16 bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden">
          <div className="bg-slate-900 p-6 text-center text-white">
            <div className="w-12 h-12 bg-indigo-500/20 border border-indigo-500/40 rounded-full flex items-center justify-center mx-auto mb-3 text-indigo-400">
              <Lock size={24} />
            </div>
            <h2 className="text-xl font-bold">Owner Dashboard Locked</h2>
            <p className="text-xs text-slate-400 mt-1">
              Enter admin dashboard credentials to view sales & profit analytics.
            </p>
          </div>

          <form onSubmit={handleDashboardLogin} className="p-6 space-y-4">
            {dashError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-lg text-sm flex items-center space-x-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{dashError}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Dashboard Username
              </label>
              <input
                type="text"
                required
                value={dashUsername}
                onChange={(e) => setDashUsername(e.target.value)}
                placeholder="Enter username (om)"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Dashboard Password
              </label>
              <input
                type="password"
                required
                value={dashPassword}
                onChange={(e) => setDashPassword(e.target.value)}
                placeholder="Enter dashboard password"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors shadow-sm"
            >
              Unlock Dashboard
            </button>
          </form>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Business Analytics Dashboard</h2>
            <p className="text-sm text-gray-500">
              Live profit, sales revenue, and Godown vs. Shop stock overview.
            </p>
          </div>
          <button
            onClick={() => setIsDashboardAuthenticated(false)}
            className="inline-flex items-center space-x-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Unlock size={15} />
            <span>Lock Dashboard</span>
          </button>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center space-x-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
              <TrendingUp size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Today&apos;s Sales
              </p>
              <p className="text-2xl font-bold text-gray-800">
                ₹{metrics.todaySales.toLocaleString()}
              </p>
              <p className="text-xs text-emerald-600 font-semibold mt-0.5">
                Today&apos;s Profit: ₹{metrics.todayProfit.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center space-x-4">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
              <FileText size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Total Revenue
              </p>
              <p className="text-2xl font-bold text-gray-800">
                ₹{metrics.totalRevenue.toLocaleString()}
              </p>
              <p className="text-xs text-emerald-600 font-semibold mt-0.5">
                Net Profit: ₹{metrics.totalProfit.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center space-x-4">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <Store size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Shop / Godown Stock
              </p>
              <p className="text-2xl font-bold text-gray-800">
                {metrics.totalShopStock}{' '}
                <span className="text-sm font-normal text-gray-500">shop</span>
              </p>
              <p className="text-xs text-amber-600 font-semibold mt-0.5">
                Godown: {metrics.totalGodownStock.toLocaleString()} units
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center space-x-4">
            <div className="p-3 bg-red-50 text-red-600 rounded-xl">
              <AlertCircle size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Customers & Alerts
              </p>
              <p className="text-2xl font-bold text-gray-800">
                {metrics.totalCustomers}{' '}
                <span className="text-sm font-normal text-gray-500">buyers</span>
              </p>
              <p className="text-xs text-red-600 font-semibold mt-0.5">
                {metrics.lowStockAlerts} low-stock item{metrics.lowStockAlerts === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </div>

        {/* Recent Sales Table (Customer listed 1st column) */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="font-bold text-gray-800">Recent Sales & Profit Log</h3>
            <span className="text-xs text-gray-500">{salesHistory.length} total bills</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Customer
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Invoice ID
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Date
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">
                    Sale Total
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">
                    Profit
                  </th>
                </tr>
              </thead>
              <tbody>
                {salesHistory.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-8 text-center text-gray-500 text-sm">
                      No sales recorded yet.
                    </td>
                  </tr>
                ) : (
                  salesHistory.slice(0, 10).map((sale) => (
                    <tr
                      key={sale.id}
                      className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                    >
                      <td className="py-3.5 px-6">
                        <div className="font-semibold text-gray-800">
                          {sale.customer?.name || 'Walk-in Customer'}
                        </div>
                        {sale.customer?.phone && (
                          <div className="text-xs text-gray-400 font-mono">
                            {sale.customer.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-6 font-mono text-xs text-indigo-600 font-semibold">
                        {sale.id}
                      </td>
                      <td className="py-3.5 px-6 text-sm text-gray-600">
                        {new Date(sale.date).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-6 text-right font-bold text-gray-800">
                        ₹{sale.total.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-6 text-right font-bold text-emerald-600">
                        +₹{(sale.profit || 0).toLocaleString()}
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
  };

  // --- MAIN SHELL ---
  const headerTitles = {
    pos: 'Point of Sale (POS)',
    inventory: 'Inventory Management',
    customers: 'Customers Directory',
    invoices_list: 'Invoices & Sales History',
    invoice: 'Invoice Preview',
    dashboard: 'Owner Dashboard'
  };

  return (
    <div className="flex h-screen bg-gray-50 font-sans text-gray-900 overflow-hidden relative">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Studio-Level Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-72 bg-slate-900 text-slate-300 flex flex-col shrink-0 transition-transform duration-200 ease-in-out print:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="p-6 flex items-center justify-between mb-2">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-amber-500 rounded-full flex items-center justify-center text-white shrink-0">
              <span className="text-2xl font-serif italic font-bold">Om</span>
            </div>
            <span className="text-xl font-bold text-white tracking-wide">Agarbatti CRM</span>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg"
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation Links (POS -> Inventory -> Customers -> Invoices -> Dashboard) */}
        <nav className="flex-1 px-4 space-y-2">
          {[
            { id: 'pos', icon: ScanLine, label: 'Point of Sale (POS)' },
            { id: 'inventory', icon: Package, label: 'Inventory (Stock)' },
            { id: 'customers', icon: Users, label: 'Customers' },
            { id: 'invoices_list', icon: FileText, label: 'Invoices' },
            { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' }
          ].map((item) => {
            const IconComponent = item.icon;
            const isActive =
              activeTab === item.id ||
              (activeTab === 'invoice' && item.id === 'invoices_list');

            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center space-x-4 px-4 py-3.5 rounded-xl transition-all duration-200 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-lg font-semibold'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white font-medium'
                }`}
              >
                <IconComponent size={24} strokeWidth={1.75} />
                <span className="text-base">{item.label}</span>
                {item.id === 'dashboard' && !isDashboardAuthenticated && (
                  <Lock size={15} className="ml-auto opacity-50" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom User Profile & Logout */}
        <div className="p-4 border-t border-slate-800/60">
          <div className="flex items-center justify-between bg-slate-800/60 p-3 rounded-xl">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-white font-bold">
                O
              </div>
              <div className="text-left text-sm">
                <p className="text-white font-semibold">Om Admin</p>
                <p className="text-slate-400 text-xs">Shop Owner</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
              title="Logout"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-8 shrink-0 print:hidden">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-gray-800">
              {headerTitles[activeTab] || 'Om Agarbatti CRM'}
            </h1>
          </div>
          <div className="text-xs sm:text-sm font-medium text-gray-500 bg-gray-100 px-3 py-1.5 rounded-full flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Synced to cloud</span>
          </div>
        </header>

        {/* Active View Content */}
        <div className="flex-1 overflow-auto p-4 sm:p-8">
          {dataLoading && inventory.length === 0 && (
            <div className="mb-4 text-sm text-gray-500">Loading your data...</div>
          )}
          {activeTab === 'pos' && renderPOS()}
          {activeTab === 'inventory' && renderInventory()}
          {activeTab === 'customers' && renderCustomers()}
          {activeTab === 'invoices_list' && renderInvoicesList()}
          {activeTab === 'invoice' && renderInvoice()}
          {activeTab === 'dashboard' && renderDashboardProtected()}
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 print:hidden">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6">
            <h3 className="text-lg font-bold text-gray-800 mb-2">Confirm Delete</h3>
            <p className="text-sm text-gray-600 mb-5">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-gray-800">&quot;{deleteConfirm.name}&quot;</span>?
              This action cannot be undone.
            </p>
            <div className="flex space-x-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteAction}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-semibold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center space-x-2 text-sm font-medium print:hidden">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}