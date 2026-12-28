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
  TrendingDown,
  FileText,
  Edit,
  Tag,
  Menu,
  X,
  Copy,
  Check,
  MessageCircle,
  ArrowLeft,
  Calendar,
  Filter,
  BarChart3,
  Layers,
  Warehouse,
  Award,
  History,
  Eye,
  EyeOff,
  Loader2,
  ArrowUpDown,
  FolderPlus,
  AlertTriangle,
  PackageX,
  IndianRupee
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import cloud from './lib/cloud.js';
import { useCloudSync } from './lib/useCloudSync.js';

// ============================================================================
// CONSTANTS
// ============================================================================
// The shop data (products, categories, customers, invoices, stock history) lives ONLY in Supabase.
// There is no built-in sample data and nothing is cached in the browser.

// Older versions of this app saved a private copy of the data in the browser (localStorage).
// That copy is never used any more. If one is still sitting on this device we show it once,
// let the owner import or discard it, and then delete it.
const LEGACY_KEYS = {
  categories: 'om_crm_categories_v1',
  inventory: 'om_crm_inventory_v1',
  customers: 'om_crm_customers_v1',
  salesHistory: 'om_crm_sales_v1',
  stockHistory: 'om_crm_stock_history_v1'
};
// ids of the old built-in sample records: never offered for import
const SAMPLE_IDS = new Set([
  'CAT-1', 'CAT-2', 'CAT-3', 'CAT-4',
  'P-101', 'P-102', 'P-103', 'P-104', 'P-105', 'P-106',
  'C-101', 'C-102', 'C-103', 'C-104',
  'INV-100241', 'INV-100240'
]);
const readLegacyDeviceData = () => {
  const out = {};
  Object.entries(LEGACY_KEYS).forEach(([key, storageKey]) => {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
      out[key] = Array.isArray(parsed) ? parsed.filter((x) => x && x.id && !SAMPLE_IDS.has(x.id)) : [];
    } catch (err) {
      out[key] = [];
    }
  });
  return out;
};
const clearLegacyDeviceData = () => {
  Object.values(LEGACY_KEYS).forEach((k) => {
    try {
      window.localStorage.removeItem(k);
    } catch (err) {
      /* ignore */
    }
  });
};

// Colour choices offered when creating a category
const CATEGORY_COLORS = [
  '#4f46e5', // Indigo
  '#059669', // Emerald
  '#d97706', // Amber
  '#e11d48', // Rose
  '#0284c7', // Sky
  '#7c3aed', // Violet
  '#0d9488', // Teal
  '#ea580c'  // Orange
];

// Clean up product rows loaded from the database
const normalizeInventory = (list) =>
  (list || []).map((item) => ({
    ...item,
    categoryId: inferDefaultCategory(item),
    godownStock: Math.max(0, Number(item.godownStock) || 0),
    shopStock: Math.max(0, Number(item.shopStock) || 0),
    price: Math.max(0, Number(item.price) || 0),
    cost: Math.max(0, Number(item.cost) || 0)
  }));

const LOW_STOCK_SHOP_THRESHOLD = 15;
const LOW_STOCK_TOTAL_THRESHOLD = 50;

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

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

const inferDefaultCategory = (item) => {
  if (item.categoryId) return item.categoryId;
  const text = `${item.name || ''} ${item.tags || ''}`.toLowerCase();
  if (text.includes('cup')) return 'CAT-2';
  if (text.includes('cone')) return 'CAT-3';
  if (text.includes('zipper') || text.includes('premium') || text.includes('pack')) return 'CAT-4';
  if (text.includes('agarbatti')) return 'CAT-1';
  return '';
};

const getTotalStock = (item) => (Number(item?.godownStock) || 0) + (Number(item?.shopStock) || 0);

const getStockStatus = (item) => {
  const godown = Number(item?.godownStock) || 0;
  const shop = Number(item?.shopStock) || 0;
  const total = godown + shop;

  if (total <= 0) {
    return {
      key: 'out',
      label: 'Out of Stock',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      dotClass: 'bg-rose-500'
    };
  }
  if (shop <= 0 || shop <= LOW_STOCK_SHOP_THRESHOLD || total <= LOW_STOCK_TOTAL_THRESHOLD) {
    return {
      key: 'low',
      label: shop <= 0 ? 'Low Stock (Shop 0)' : 'Low Stock',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      dotClass: 'bg-amber-500'
    };
  }
  return {
    key: 'in',
    label: 'In Stock',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500'
  };
};

const formatCurrency = (val) => `₹${(Number(val) || 0).toLocaleString('en-IN')}`;

const formatDateShort = (date) =>
  new Date(date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

const toInputDate = (date) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Computes start, end, and previous period for comparisons
const computeDateRange = (preset, customStart, customEnd) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  let start = new Date(startOfToday);
  let end = new Date(endOfToday);
  let prevStart = null;
  let prevEnd = null;
  let label = 'Today';

  switch (preset) {
    case 'today': {
      label = `Today (${formatDateShort(start)})`;
      prevStart = new Date(startOfToday.getTime() - 86400000);
      prevEnd = new Date(endOfToday.getTime() - 86400000);
      break;
    }
    case 'yesterday': {
      start = new Date(startOfToday.getTime() - 86400000);
      end = new Date(endOfToday.getTime() - 86400000);
      label = `Yesterday (${formatDateShort(start)})`;
      prevStart = new Date(start.getTime() - 86400000);
      prevEnd = new Date(end.getTime() - 86400000);
      break;
    }
    case 'last7': {
      start = new Date(startOfToday.getTime() - 6 * 86400000);
      label = `Last 7 Days (${formatDateShort(start)} – ${formatDateShort(end)})`;
      prevEnd = new Date(start.getTime() - 1);
      prevStart = new Date(start.getTime() - 7 * 86400000);
      break;
    }
    case 'last30': {
      start = new Date(startOfToday.getTime() - 29 * 86400000);
      label = `Last 30 Days (${formatDateShort(start)} – ${formatDateShort(end)})`;
      prevEnd = new Date(start.getTime() - 1);
      prevStart = new Date(start.getTime() - 30 * 86400000);
      break;
    }
    case 'thisMonth': {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      label = `This Month (${formatDateShort(start)} – ${formatDateShort(end)})`;
      prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      break;
    }
    case 'lastMonth': {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      label = `Last Month (${formatDateShort(start)} – ${formatDateShort(end)})`;
      prevStart = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear(), now.getMonth() - 1, 0, 23, 59, 59, 999);
      break;
    }
    case 'thisYear': {
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      label = `This Year (${now.getFullYear()})`;
      prevStart = new Date(now.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
      prevEnd = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
      break;
    }
    case 'custom': {
      const s = customStart ? new Date(`${customStart}T00:00:00`) : startOfToday;
      const e = customEnd ? new Date(`${customEnd}T23:59:59.999`) : endOfToday;
      start = s <= e ? s : e;
      end = e >= s ? e : s;
      label = `${formatDateShort(start)} – ${formatDateShort(end)}`;
      const span = end.getTime() - start.getTime() + 1;
      prevEnd = new Date(start.getTime() - 1);
      prevStart = new Date(start.getTime() - span);
      break;
    }
    case 'all':
    default: {
      start = new Date(0);
      end = new Date(8640000000000000);
      label = 'All Time';
      prevStart = null;
      prevEnd = null;
      break;
    }
  }

  return { start, end, prevStart, prevEnd, label };
};

const calcPercentChange = (current, previous) => {
  if (previous === null || previous === undefined) return null;
  if (previous === 0) {
    if (current === 0) return 0;
    return 100;
  }
  return Math.round(((current - previous) / previous) * 100);
};

// ============================================================================
// FULL-SCREEN CINEMATIC INCENSE STICK & SMOKE CANVAS
// ============================================================================

function IncenseHeroCanvas({ isMobile = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Subtle floating dust motes caught in the warm amber light
    const motes = Array.from({ length: 22 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.4,
      speedY: 0.00012 + Math.random() * 0.00022,
      driftPhase: Math.random() * Math.PI * 2,
      alpha: 0.06 + Math.random() * 0.14
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawSmokeRibbon = (
      tipX,
      tipY,
      time,
      {
        phaseOffset,
        freq1,
        freq2,
        ampScale,
        baseWidth,
        maxWidth,
        maxOpacity,
        riseHeight,
        driftX,
        warmTint
      }
    ) => {
      const steps = 64;
      const pts = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps; // 0 at ember tip -> 1 at top
        const y = tipY - t * riseHeight;

        // Keep smoke tight & laminar near the ember, then curl organically upward
        const curlEnvelope = Math.pow(t, 1.45);
        const wave1 = Math.sin(t * freq1 - time * 1.05 + phaseOffset) * 26 * ampScale;
        const wave2 = Math.cos(t * freq2 - time * 0.68 + phaseOffset * 1.7) * 16 * ampScale;
        const wave3 = Math.sin(t * 2.1 - time * 0.35 + phaseOffset * 0.5) * 12 * ampScale;

        const x = tipX + (wave1 + wave2 + wave3) * curlEnvelope + driftX * Math.pow(t, 1.3);
        const w = baseWidth + (maxWidth - baseWidth) * Math.pow(t, 1.35);

        // Smooth fade-in right above the ember and gentle dissipation near top
        const fadeIn = Math.min(1, t * 14);
        const fadeOut = Math.pow(1 - t, 1.45);
        const alpha = maxOpacity * fadeIn * fadeOut;

        pts.push({ x, y, w, alpha, t });
      }

      // Draw soft outer ribbon segments for silky volumetric depth
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        if (p0.alpha < 0.002) continue;

        // Delicate warm-slate smoke wisps designed for a light minimal ivory canvas
        const r = Math.round(126 + warmTint * (1 - p0.t) * 26);
        const g = Math.round(122 + warmTint * (1 - p0.t) * 18);
        const b = Math.round(128 + warmTint * (1 - p0.t) * 6);

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(p0.alpha * 1.15).toFixed(4)})`;
        ctx.lineWidth = p0.w;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    };

    const render = (now) => {
      const time = now * 0.001;
      ctx.clearRect(0, 0, width, height);

      // 1. Soft sunlit alabaster / warm ivory minimal backdrop
      const bgGrad = ctx.createRadialGradient(
        isMobile ? width * 0.5 : width * 0.32,
        isMobile ? height * 0.55 : height * 0.58,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.95
      );
      bgGrad.addColorStop(0, '#fcfbf9');
      bgGrad.addColorStop(0.5, '#f6f3ee');
      bgGrad.addColorStop(1, '#ede8e0');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Compute responsive geometry for holder & incense stick
      const holderX = isMobile ? width * 0.42 : width * 0.25;
      const holderY = isMobile ? height * 0.86 : height * 0.84;

      const stickLength = isMobile
        ? Math.min(width * 0.44, height * 0.48, 175)
        : Math.min(width * 0.24, height * 0.42, 310);

      // Graceful ~40 degree upward angle
      const angle = isMobile ? -Math.PI * 0.24 : -Math.PI * 0.22;
      const baseStickX = holderX + 10;
      const baseStickY = holderY - 8;
      const tipX = baseStickX + Math.cos(angle) * stickLength;
      const tipY = baseStickY + Math.sin(angle) * stickLength;

      // Ember gentle breathing pulse
      const emberPulse = 0.86 + Math.sin(time * 2.4) * 0.1 + Math.sin(time * 5.7) * 0.04;

      // 2. Subtle warm sunlight / amber aura near the burning tip
      const ambientGlow = ctx.createRadialGradient(
        tipX,
        tipY,
        2,
        tipX,
        tipY,
        isMobile ? 140 : 240
      );
      ambientGlow.addColorStop(0, `rgba(234, 138, 62, ${(0.14 * emberPulse).toFixed(3)})`);
      ambientGlow.addColorStop(0.35, `rgba(217, 119, 6, ${(0.05 * emberPulse).toFixed(3)})`);
      ambientGlow.addColorStop(1, 'rgba(217, 119, 6, 0)');
      ctx.fillStyle = ambientGlow;
      ctx.fillRect(0, 0, width, height);

      // 3. Subtle floating dust motes in warm light
      motes.forEach((m) => {
        m.y -= m.speedY;
        if (m.y < -0.05) {
          m.y = 1.05;
          m.x = Math.random();
        }
        const mx = m.x * width + Math.sin(time * 0.6 + m.driftPhase) * 14;
        const my = m.y * height;
        const distToTip = Math.hypot(mx - tipX, my - tipY);
        const proximityBoost = Math.max(0, 1 - distToTip / (isMobile ? 220 : 380));
        const finalAlpha = m.alpha * (0.2 + proximityBoost * 0.9);

        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(180, 130, 72, ${finalAlpha.toFixed(3)})`;
        ctx.fill();
      });

      // 4. Layered realistic rising smoke ribbons (rendered behind/above tip)
      const riseHeight = isMobile ? tipY + 40 : tipY + 60;

      // Soft wide misty halo ribbon
      drawSmokeRibbon(tipX, tipY - 2, time, {
        phaseOffset: 0.4,
        freq1: 4.2,
        freq2: 2.3,
        ampScale: isMobile ? 0.8 : 1.25,
        baseWidth: 4,
        maxWidth: isMobile ? 46 : 74,
        maxOpacity: 0.06,
        riseHeight,
        driftX: isMobile ? -12 : -24,
        warmTint: 0.6
      });

      // Secondary silky curling strand
      drawSmokeRibbon(tipX, tipY - 1, time, {
        phaseOffset: 2.1,
        freq1: 5.8,
        freq2: 3.1,
        ampScale: isMobile ? 0.7 : 1.05,
        baseWidth: 2.2,
        maxWidth: isMobile ? 26 : 42,
        maxOpacity: 0.11,
        riseHeight: riseHeight * 0.96,
        driftX: isMobile ? 10 : 18,
        warmTint: 0.4
      });

      // Primary fine laminar-to-sinuous incense wisp
      drawSmokeRibbon(tipX, tipY - 1, time, {
        phaseOffset: 0,
        freq1: 6.4,
        freq2: 3.7,
        ampScale: isMobile ? 0.65 : 0.95,
        baseWidth: 1.5,
        maxWidth: isMobile ? 14 : 22,
        maxOpacity: 0.22,
        riseHeight: riseHeight * 0.92,
        driftX: isMobile ? -4 : -8,
        warmTint: 0.9
      });

      // Delicate inner highlight filament near the ember
      drawSmokeRibbon(tipX, tipY - 1, time, {
        phaseOffset: 0.15,
        freq1: 6.4,
        freq2: 3.7,
        ampScale: isMobile ? 0.62 : 0.9,
        baseWidth: 0.9,
        maxWidth: isMobile ? 5 : 8,
        maxOpacity: 0.25,
        riseHeight: riseHeight * 0.58,
        driftX: isMobile ? -2 : -5,
        warmTint: 1.0
      });

      // 5. Soft travertine surface horizon under the holder
      const surfaceY = holderY + 12;
      const surfaceGrad = ctx.createLinearGradient(0, surfaceY - 10, 0, height);
      surfaceGrad.addColorStop(0, 'rgba(180, 168, 152, 0.08)');
      surfaceGrad.addColorStop(0.2, 'rgba(232, 225, 214, 0.55)');
      surfaceGrad.addColorStop(1, 'rgba(222, 214, 202, 0.85)');
      ctx.fillStyle = surfaceGrad;
      ctx.fillRect(0, surfaceY - 4, width, height - surfaceY + 4);

      // Soft contact shadow beneath the incense holder
      const shadowGrad = ctx.createRadialGradient(
        holderX + 26,
        holderY + 10,
        4,
        holderX + 26,
        holderY + 10,
        isMobile ? 70 : 110
      );
      shadowGrad.addColorStop(0, 'rgba(87, 76, 63, 0.22)');
      shadowGrad.addColorStop(1, 'rgba(87, 76, 63, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(holderX + 26, holderY + 10, isMobile ? 68 : 108, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 6. Minimal Travertine & Brushed Champagne-Brass Incense Holder
      ctx.save();
      const dishRx = isMobile ? 48 : 74;
      const dishRy = isMobile ? 9 : 13;

      const dishGrad = ctx.createLinearGradient(
        holderX - dishRx,
        holderY,
        holderX + dishRx + 55,
        holderY
      );
      dishGrad.addColorStop(0, '#cfc5b7');
      dishGrad.addColorStop(0.32, '#e6dfd4');
      dishGrad.addColorStop(0.6, '#d9cdb9');
      dishGrad.addColorStop(0.85, '#bfb3a1');
      dishGrad.addColorStop(1, '#a89c8a');

      ctx.beginPath();
      ctx.ellipse(holderX + 28, holderY + 4, dishRx, dishRy, 0, 0, Math.PI * 2);
      ctx.fillStyle = dishGrad;
      ctx.fill();

      // Subtle champagne rim highlight
      ctx.beginPath();
      ctx.ellipse(holderX + 28, holderY + 2, dishRx - 1, dishRy - 2, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Inner recessed ceramic ash tray
      ctx.beginPath();
      ctx.ellipse(holderX + 28, holderY + 2.5, dishRx * 0.76, dishRy * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ddd5c8';
      ctx.fill();

      // Delicate fine grey ash resting in the tray below the burning tip
      const ashCenterX = holderX + 44;
      const ashCenterY = holderY + 3;
      const ashGrad = ctx.createRadialGradient(ashCenterX, ashCenterY, 1, ashCenterX, ashCenterY, 18);
      ashGrad.addColorStop(0, 'rgba(120, 113, 108, 0.25)');
      ashGrad.addColorStop(1, 'rgba(120, 113, 108, 0)');
      ctx.fillStyle = ashGrad;
      ctx.beginPath();
      ctx.ellipse(ashCenterX, ashCenterY, 18, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brushed brass incense pin mount
      const mountGrad = ctx.createRadialGradient(
        holderX + 2,
        holderY - 8,
        1,
        holderX + 4,
        holderY - 3,
        15
      );
      mountGrad.addColorStop(0, '#f7e3b5');
      mountGrad.addColorStop(0.45, '#c9a362');
      mountGrad.addColorStop(0.85, '#8f6c38');
      mountGrad.addColorStop(1, '#634923');

      ctx.beginPath();
      ctx.arc(holderX + 5, holderY - 3, isMobile ? 10 : 13, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = mountGrad;
      ctx.fill();
      ctx.restore();

      // 7. Realistic Indian Agarbatti (Bamboo Base + Masala Paste + Ash + Ember)
      ctx.save();
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Bare bamboo stem segment emerging from brass mount
      const bambooEndFrac = 0.16;
      const bambooEndX = baseStickX + cosA * (stickLength * bambooEndFrac);
      const bambooEndY = baseStickY + sinA * (stickLength * bambooEndFrac);

      ctx.beginPath();
      ctx.moveTo(baseStickX, baseStickY);
      ctx.lineTo(bambooEndX, bambooEndY);
      ctx.strokeStyle = '#c4a478';
      ctx.lineWidth = isMobile ? 2.0 : 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Coated sandalwood / masala agarbatti body
      const ashStartFrac = 0.965;
      const ashStartX = baseStickX + cosA * (stickLength * ashStartFrac);
      const ashStartY = baseStickY + sinA * (stickLength * ashStartFrac);

      const stickGrad = ctx.createLinearGradient(bambooEndX, bambooEndY, ashStartX, ashStartY);
      stickGrad.addColorStop(0, '#4a3a30');
      stickGrad.addColorStop(0.65, '#3b2e26');
      stickGrad.addColorStop(0.92, '#4d3a2f');
      stickGrad.addColorStop(1, '#5e4234');

      ctx.beginPath();
      ctx.moveTo(bambooEndX, bambooEndY);
      ctx.lineTo(ashStartX, ashStartY);
      ctx.strokeStyle = stickGrad;
      ctx.lineWidth = isMobile ? 3.4 : 4.2;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Delicate burnt ash tip
      ctx.beginPath();
      ctx.moveTo(ashStartX, ashStartY);
      ctx.lineTo(tipX, tipY);
      ctx.strokeStyle = '#a8a29e';
      ctx.lineWidth = isMobile ? 2.8 : 3.4;
      ctx.lineCap = 'round';
      ctx.stroke();

      // 8. Subtle Glowing Burning Ember Tip
      const outerEmber = ctx.createRadialGradient(tipX, tipY, 0.5, tipX, tipY, 16 * emberPulse);
      outerEmber.addColorStop(0, `rgba(234, 88, 12, ${(0.55 * emberPulse).toFixed(3)})`);
      outerEmber.addColorStop(0.45, `rgba(245, 158, 11, ${(0.18 * emberPulse).toFixed(3)})`);
      outerEmber.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = outerEmber;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 16 * emberPulse, 0, Math.PI * 2);
      ctx.fill();

      // Warm ember ring
      ctx.beginPath();
      ctx.arc(tipX, tipY, isMobile ? 2.5 : 3.0, 0, Math.PI * 2);
      ctx.fillStyle = '#ea580c';
      ctx.fill();

      // Incandescent amber-white core
      ctx.beginPath();
      ctx.arc(tipX, tipY, isMobile ? 1.2 : 1.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 244, 214, ${(0.95 * emberPulse).toFixed(3)})`;
      ctx.fill();
      ctx.restore();

      animationFrameId = window.requestAnimationFrame(render);
    };

    animationFrameId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
    };
  }, [isMobile]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    />
  );
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  // --- AUTHENTICATION STATES (Preserved) ---
  // Tier 1: Main CRM Login (checked by Supabase Auth)
  const [isAuthenticated, setIsAuthenticated] = useState(() => cloud.hasSession());
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Tier 2: Dashboard Login (checked on the server, not stored in this file)
  const [isDashboardAuthenticated, setIsDashboardAuthenticated] = useState(false);
  const [dashUsername, setDashUsername] = useState('');
  const [dashPassword, setDashPassword] = useState('');
  const [dashError, setDashError] = useState('');

  // --- NAVIGATION STATE (POS is 1st & default) ---
  const [activeTab, setActiveTab] = useState('pos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // --- CORE DATA STATES: filled from Supabase after login (no built-in or browser-saved data) ---
  const [categories, setCategories] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [salesHistory, setSalesHistory] = useState([]);
  const [stockHistory, setStockHistory] = useState([]);

  // --- DATABASE SYNC (Supabase is the single source of truth) ---
  const {
    phase: dataPhase,
    status: cloudStatus,
    loadError,
    retry: retryLoad
  } = useCloudSync({
    enabled: isAuthenticated,
    onAuthLost: () => setIsAuthenticated(false),
    data: { categories, inventory, customers, salesHistory, stockHistory },
    setters: {
      categories: setCategories,
      inventory: setInventory,
      customers: setCustomers,
      salesHistory: setSalesHistory,
      stockHistory: setStockHistory
    },
    normalize: { inventory: normalizeInventory }
  });

  // Old browser-saved data: offered once after the database has loaded, then deleted from the device.
  const [legacyOffer, setLegacyOffer] = useState(null);
  useEffect(() => {
    if (dataPhase !== 'ready') return;
    const legacy = readLegacyDeviceData();
    const legacyInv = normalizeInventory(legacy.inventory);
    const has = (list) => new Set(list.map((x) => x.id));
    const invIds = has(inventory), cusIds = has(customers), saleIds = has(salesHistory);
    const stkIds = has(stockHistory), catIds = has(categories);
    const same = (a, b) =>
      a.name === b.name &&
      Number(a.shopStock) === Number(b.shopStock) &&
      Number(a.godownStock) === Number(b.godownStock) &&
      Number(a.price) === Number(b.price) &&
      Number(a.cost) === Number(b.cost);
    const offer = {
      products: legacyInv.filter((p) => !invIds.has(p.id)),
      changedProducts: legacyInv.filter((p) => {
        const c = inventory.find((x) => x.id === p.id);
        return c && !same(c, p);
      }),
      customers: legacy.customers.filter((c) => !cusIds.has(c.id)),
      sales: legacy.salesHistory.filter((x) => !saleIds.has(x.id)),
      stock: legacy.stockHistory.filter((x) => !stkIds.has(x.id)),
      categories: legacy.categories.filter((c) => !catIds.has(c.id)),
      all: {
        inventory: legacyInv,
        customers: legacy.customers,
        salesHistory: legacy.salesHistory,
        stockHistory: legacy.stockHistory,
        categories: legacy.categories
      }
    };
    const total =
      offer.products.length + offer.changedProducts.length + offer.customers.length +
      offer.sales.length + offer.stock.length + offer.categories.length;
    if (!total) {
      clearLegacyDeviceData();
      setLegacyOffer(null);
    } else {
      setLegacyOffer(offer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataPhase]);

  const finishLegacy = (mode) => {
    const o = legacyOffer;
    if (!o) return;
    if (mode === 'discard') {
      showToast('Old data on this device was discarded.');
    } else {
      const deviceWins = mode === 'all';
      const merge = (cur, add, wins) => {
        const m = new Map(cur.map((x) => [x.id, x]));
        add.forEach((x) => {
          if (wins || !m.has(x.id)) m.set(x.id, x);
        });
        return [...m.values()];
      };
      const newestFirst = (a, b) => new Date(b.date) - new Date(a.date);
      setCategories((c) => merge(c, o.all.categories, false));
      setInventory((c) => normalizeInventory(merge(c, o.all.inventory, deviceWins)));
      setCustomers((c) => merge(c, o.all.customers, deviceWins));
      setSalesHistory((c) => merge(c, o.all.salesHistory, false).sort(newestFirst));
      setStockHistory((c) => merge(c, o.all.stockHistory, false).sort(newestFirst));
      showToast('Imported. Saving to the database…');
    }
    clearLegacyDeviceData();
    setLegacyOffer(null);
  };

  // Helper: Record Stock Movement
  const logStockMovement = (entry) => {
    const record = {
      id: `STK-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: new Date().toISOString(),
      ...entry
    };
    setStockHistory((prev) => [record, ...prev].slice(0, 500));
  };

  // Helper: Category Lookup Map
  const categoryMap = useMemo(() => {
    const map = {};
    categories.forEach((cat) => {
      map[cat.id] = cat;
    });
    return map;
  }, [categories]);

  const getCategoryInfo = (categoryId) => {
    if (categoryId && categoryMap[categoryId]) {
      return categoryMap[categoryId];
    }
    return { id: '', name: 'Uncategorized', color: '#64748b' };
  };

  // --- GLOBAL DATE RANGE & ANALYTICS FILTER STATES ---
  const [datePreset, setDatePreset] = useState('last30');
  const [customStartDate, setCustomStartDate] = useState(() =>
    toInputDate(new Date(Date.now() - 29 * 86400000))
  );
  const [customEndDate, setCustomEndDate] = useState(() => toInputDate(new Date()));
  const [chartGranularity, setChartGranularity] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [topProductsLimit, setTopProductsLimit] = useState('5'); // '5' | '10' | 'all'
  const [topProductsCategory, setTopProductsCategory] = useState('all');
  const [productChartMetric, setProductChartMetric] = useState('qty'); // 'qty' | 'revenue'

  // --- POS STATES ---
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posBarcode, setPosBarcode] = useState('');
  const [posSearchQuery, setPosSearchQuery] = useState('');
  const [posCategoryFilter, setPosCategoryFilter] = useState('all');
  const [cart, setCart] = useState([]);
  const [posError, setPosError] = useState('');
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);
  const [currentInvoice, setCurrentInvoice] = useState(null);
  const barcodeInputRef = useRef(null);

  // --- INVENTORY FILTER & SORT STATES ---
  const [inventorySearchQuery, setInventorySearchQuery] = useState('');
  const [inventoryCategoryFilter, setInventoryCategoryFilter] = useState('all');
  const [inventoryStatusFilter, setInventoryStatusFilter] = useState('all');
  const [inventorySortBy, setInventorySortBy] = useState('default');
  const [selectedProductDetail, setSelectedProductDetail] = useState(null);

  // --- CUSTOMER & INVOICE SEARCH STATES ---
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
    categoryId: '',
    tags: '',
    price: '',
    cost: '',
    godownStock: '0',
    shopStock: '0'
  });

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryForm, setCategoryForm] = useState({ id: '', name: '', color: CATEGORY_COLORS[0] });
  const [categoryError, setCategoryError] = useState('');

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerForm, setCustomerForm] = useState({ id: '', name: '', phone: '', tags: '' });

  // Custom Delete Confirmation Modal (No browser confirm/alert)
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { type: 'product' | 'customer' | 'category', id, name }

  const [toastMessage, setToastMessage] = useState('');
  const [copiedPhones, setCopiedPhones] = useState(false);

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? '' : prev));
    }, 3000);
  };

  // --- AUTH HANDLERS (Exact Credentials Preserved) ---
  const handleMainLogin = async (e) => {
    e.preventDefault();
    if (isLoggingIn) return;

    setLoginError('');
    setIsLoggingIn(true);
    try {
      await cloud.login(loginUsername, loginPassword);
      setIsAuthenticated(true);
      setLoginError('');
      setShowLoginPassword(false);
      setActiveTab('pos');
    } catch (err) {
      setLoginError(err.message || 'Login failed. Please try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDashboardLogin = async (e) => {
    e.preventDefault();
    if (dashUsername.trim().toLowerCase() !== 'om') {
      setDashError('Invalid dashboard credentials.');
      return;
    }
    try {
      const ok = await cloud.checkPin(dashPassword);
      if (ok) {
        setIsDashboardAuthenticated(true);
        setDashError('');
        setDashUsername('');
        setDashPassword('');
      } else {
        setDashError('Invalid dashboard credentials.');
      }
    } catch (err) {
      setDashError('Could not verify. Check your internet connection.');
    }
  };

  const handleLogout = () => {
    cloud.logout();
    setCategories([]);
    setInventory([]);
    setCustomers([]);
    setSalesHistory([]);
    setStockHistory([]);
    setLegacyOffer(null);
    setIsAuthenticated(false);
    setIsDashboardAuthenticated(false);
    setLoginUsername('');
    setLoginPassword('');
    setDashUsername('');
    setDashPassword('');
    setActiveTab('pos');
  };

  // ============================================================================
  // DERIVED INVENTORY & SALES METRICS (Single Source of Truth)
  // ============================================================================

  const inventoryStats = useMemo(() => {
    let totalGodownStock = 0;
    let totalShopStock = 0;
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    inventory.forEach((item) => {
      const godown = Number(item.godownStock) || 0;
      const shop = Number(item.shopStock) || 0;
      const total = godown + shop;
      totalGodownStock += godown;
      totalShopStock += shop;
      totalCostValue += total * (Number(item.cost) || 0);
      totalRetailValue += total * (Number(item.price) || 0);

      const status = getStockStatus(item);
      if (status.key === 'out') outOfStockCount += 1;
      else if (status.key === 'low') lowStockCount += 1;
      else inStockCount += 1;
    });

    return {
      totalProducts: inventory.length,
      totalGodownStock,
      totalShopStock,
      totalAvailableStock: totalGodownStock + totalShopStock,
      totalCostValue,
      totalRetailValue,
      inStockCount,
      lowStockCount,
      outOfStockCount
    };
  }, [inventory]);

  const allTimeProductSalesMap = useMemo(() => {
    const map = {};
    salesHistory.forEach((sale) => {
      (sale.items || []).forEach((item) => {
        if (!map[item.id]) {
          map[item.id] = { qty: 0, revenue: 0, profit: 0 };
        }
        const qty = Number(item.qty) || 0;
        const price = Number(item.price) || 0;
        const cost = Number(item.cost) || 0;
        map[item.id].qty += qty;
        map[item.id].revenue += price * qty;
        map[item.id].profit += (price - cost) * qty;
      });
    });
    return map;
  }, [salesHistory]);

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

  const matchedPosCustomer = useMemo(() => {
    const phone = posCustomerPhone.trim();
    if (!phone) return null;
    return customers.find((c) => c.phone === phone) || null;
  }, [posCustomerPhone, customers]);

  // --- GLOBAL DATE RANGE ANALYTICS ---
  const dateRange = useMemo(
    () => computeDateRange(datePreset, customStartDate, customEndDate),
    [datePreset, customStartDate, customEndDate]
  );

  const analytics = useMemo(() => {
    const currentSales = salesHistory.filter((sale) => {
      const d = new Date(sale.date);
      return d >= dateRange.start && d <= dateRange.end;
    });

    const prevSales =
      dateRange.prevStart && dateRange.prevEnd
        ? salesHistory.filter((sale) => {
            const d = new Date(sale.date);
            return d >= dateRange.prevStart && d <= dateRange.prevEnd;
          })
        : null;

    const sumMetrics = (list) => {
      let revenue = 0;
      let profit = 0;
      let units = 0;
      list.forEach((sale) => {
        revenue += Number(sale.total) || 0;
        profit += Number(sale.profit) || 0;
        (sale.items || []).forEach((i) => {
          units += Number(i.qty) || 0;
        });
      });
      return { revenue, profit, units, orders: list.length };
    };

    const current = sumMetrics(currentSales);
    const previous = prevSales ? sumMetrics(prevSales) : null;

    // Build Sales & Profit Trend Series
    const bucketMap = {};
    currentSales.forEach((sale) => {
      const d = new Date(sale.date);
      let key = '';
      let label = '';
      let sortTime = 0;

      if (chartGranularity === 'monthly') {
        const startOfMonth = new Date(d.getFullYear(), d.getMonth(), 1);
        key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        label = startOfMonth.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
        sortTime = startOfMonth.getTime();
      } else if (chartGranularity === 'weekly') {
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const weekStart = new Date(d.getFullYear(), d.getMonth(), diff);
        key = toInputDate(weekStart);
        label = `Wk ${weekStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
        sortTime = weekStart.getTime();
      } else {
        key = toInputDate(d);
        label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        sortTime = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      }

      if (!bucketMap[key]) {
        bucketMap[key] = { key, label, sortTime, revenue: 0, profit: 0, orders: 0 };
      }
      bucketMap[key].revenue += Number(sale.total) || 0;
      bucketMap[key].profit += Number(sale.profit) || 0;
      bucketMap[key].orders += 1;
    });

    const trendSeries = Object.values(bucketMap).sort((a, b) => a.sortTime - b.sortTime);

    // Product Performance (from actual invoice items)
    const productPerfMap = {};
    currentSales.forEach((sale) => {
      (sale.items || []).forEach((item) => {
        const invMatch = inventory.find((p) => p.id === item.id);
        const catId = invMatch?.categoryId ?? item.categoryId ?? inferDefaultCategory(item);
        const qty = Number(item.qty) || 0;
        const rev = (Number(item.price) || 0) * qty;
        const prof = ((Number(item.price) || 0) - (Number(item.cost) || 0)) * qty;

        if (!productPerfMap[item.id]) {
          productPerfMap[item.id] = {
            id: item.id,
            name: invMatch?.name || item.name,
            categoryId: catId,
            qty: 0,
            revenue: 0,
            profit: 0,
            shopStock: invMatch ? invMatch.shopStock : 0,
            godownStock: invMatch ? invMatch.godownStock : 0
          };
        }
        productPerfMap[item.id].qty += qty;
        productPerfMap[item.id].revenue += rev;
        productPerfMap[item.id].profit += prof;
      });
    });

    const allProductPerf = Object.values(productPerfMap);

    // Category Performance (Sales + Stock)
    const catPerfMap = {};
    categories.forEach((cat) => {
      catPerfMap[cat.id] = {
        id: cat.id,
        name: cat.name,
        color: cat.color,
        revenue: 0,
        profit: 0,
        qtySold: 0,
        stockQty: 0,
        productCount: 0
      };
    });

    const ensureCat = (catId) => {
      const key = catId && catPerfMap[catId] ? catId : 'UNCATEGORIZED';
      if (!catPerfMap[key]) {
        catPerfMap[key] = {
          id: key,
          name: 'Uncategorized',
          color: '#64748b',
          revenue: 0,
          profit: 0,
          qtySold: 0,
          stockQty: 0,
          productCount: 0
        };
      }
      return catPerfMap[key];
    };

    inventory.forEach((item) => {
      const bucket = ensureCat(item.categoryId);
      bucket.stockQty += getTotalStock(item);
      bucket.productCount += 1;
    });

    allProductPerf.forEach((p) => {
      const bucket = ensureCat(p.categoryId);
      bucket.revenue += p.revenue;
      bucket.profit += p.profit;
      bucket.qtySold += p.qty;
    });

    const categoryPerformance = Object.values(catPerfMap)
      .filter((c) => c.productCount > 0 || c.qtySold > 0)
      .sort((a, b) => b.revenue - a.revenue);

    return {
      currentSales,
      current,
      previous,
      revenueChange: previous ? calcPercentChange(current.revenue, previous.revenue) : null,
      profitChange: previous ? calcPercentChange(current.profit, previous.profit) : null,
      ordersChange: previous ? calcPercentChange(current.orders, previous.orders) : null,
      unitsChange: previous ? calcPercentChange(current.units, previous.units) : null,
      trendSeries,
      allProductPerf,
      categoryPerformance
    };
  }, [salesHistory, dateRange, chartGranularity, inventory, categories]);

  // ============================================================================
  // BUSINESS HANDLERS (Inventory, Categories, Customers, POS)
  // ============================================================================

  const handleSaveCategory = (e) => {
    e.preventDefault();
    setCategoryError('');
    const trimmed = categoryForm.name.trim();
    if (!trimmed) {
      setCategoryError('Category name is required.');
      return;
    }

    const duplicate = categories.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.id !== categoryForm.id
    );
    if (duplicate) {
      setCategoryError('A category with this name already exists.');
      return;
    }

    if (categoryForm.id) {
      setCategories((prev) =>
        prev.map((c) =>
          c.id === categoryForm.id ? { ...c, name: trimmed, color: categoryForm.color } : c
        )
      );
      showToast(`Updated category "${trimmed}".`);
    } else {
      setCategories((prev) => [
        ...prev,
        {
          id: `CAT-${Date.now().toString().slice(-6)}`,
          name: trimmed,
          color: categoryForm.color
        }
      ]);
      showToast(`Created category "${trimmed}".`);
    }

    setCategoryForm({
      id: '',
      name: '',
      color: CATEGORY_COLORS[(categories.length + 1) % CATEGORY_COLORS.length]
    });
  };

  const handlePurchase = (e) => {
    e.preventDefault();
    const qty = parseInt(purchaseForm.qty, 10);
    if (!purchaseForm.itemId || isNaN(qty) || qty <= 0) return;

    const target = inventory.find((i) => i.id === purchaseForm.itemId);
    if (!target) return;

    const updatedCost = purchaseForm.cost !== '' ? Math.max(0, Number(purchaseForm.cost)) : null;
    const newGodown = target.godownStock + qty;

    setInventory((prev) =>
      prev.map((item) =>
        item.id === purchaseForm.itemId
          ? {
              ...item,
              godownStock: newGodown,
              cost: updatedCost !== null && !isNaN(updatedCost) ? updatedCost : item.cost
            }
          : item
      )
    );

    logStockMovement({
      productId: target.id,
      productName: target.name,
      type: 'PURCHASE',
      qtyChange: `+${qty} Godown`,
      godownAfter: newGodown,
      shopAfter: target.shopStock,
      note: 'Wholesale stock purchase added to Godown'
    });

    setShowPurchaseModal(false);
    setPurchaseForm({ itemId: '', qty: '', cost: '' });
    showToast(`Added ${qty} units of "${target.name}" to Godown.`);
  };

  const handleTransfer = (e) => {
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

    const newGodown = item.godownStock - qty;
    const newShop = item.shopStock + qty;

    setInventory((prev) =>
      prev.map((i) =>
        i.id === transferForm.itemId ? { ...i, godownStock: newGodown, shopStock: newShop } : i
      )
    );

    logStockMovement({
      productId: item.id,
      productName: item.name,
      type: 'TRANSFER',
      qtyChange: `${qty} G → S`,
      godownAfter: newGodown,
      shopAfter: newShop,
      note: 'Transferred from Godown to Shop'
    });

    setShowTransferModal(false);
    setTransferForm({ itemId: '', qty: '' });
    setTransferError('');
    showToast(`Transferred ${qty} units of "${item.name}" to Shop.`);
  };

  const handleSaveProduct = (e) => {
    e.preventDefault();
    const parsedPrice = Math.max(0, Number(productForm.price) || 0);
    const parsedCost = Math.max(0, Number(productForm.cost) || 0);
    const parsedGodown = Math.max(0, parseInt(productForm.godownStock, 10) || 0);
    const parsedShop = Math.max(0, parseInt(productForm.shopStock, 10) || 0);
    const cleanedTags = normalizeTags(productForm.tags);

    if (productForm.id) {
      const existing = inventory.find((i) => i.id === productForm.id);
      setInventory((prev) =>
        prev.map((i) =>
          i.id === productForm.id
            ? {
                ...i,
                name: productForm.name.trim(),
                barcode: productForm.barcode.trim(),
                categoryId: productForm.categoryId || '',
                tags: cleanedTags,
                price: parsedPrice,
                cost: parsedCost,
                godownStock: parsedGodown,
                shopStock: parsedShop
              }
            : i
        )
      );

      if (existing && (existing.godownStock !== parsedGodown || existing.shopStock !== parsedShop)) {
        logStockMovement({
          productId: existing.id,
          productName: productForm.name.trim(),
          type: 'ADJUST',
          qtyChange: `G:${parsedGodown - existing.godownStock >= 0 ? '+' : ''}${parsedGodown - existing.godownStock} / S:${parsedShop - existing.shopStock >= 0 ? '+' : ''}${parsedShop - existing.shopStock}`,
          godownAfter: parsedGodown,
          shopAfter: parsedShop,
          note: 'Manual stock adjustment via Product Edit'
        });
      }
      showToast('Product updated successfully.');
    } else {
      const newId = `P-${Date.now().toString().slice(-6)}`;
      setInventory((prev) => [
        ...prev,
        {
          id: newId,
          name: productForm.name.trim(),
          barcode: productForm.barcode.trim(),
          categoryId: productForm.categoryId || '',
          tags: cleanedTags,
          price: parsedPrice,
          cost: parsedCost,
          godownStock: parsedGodown,
          shopStock: parsedShop
        }
      ]);
      logStockMovement({
        productId: newId,
        productName: productForm.name.trim(),
        type: 'OPENING',
        qtyChange: `+${parsedGodown + parsedShop} Total`,
        godownAfter: parsedGodown,
        shopAfter: parsedShop,
        note: 'Opening stock added on product creation'
      });
      showToast('New product added to inventory.');
    }
    setShowProductModal(false);
  };

  const handleSaveCustomer = (e) => {
    e.preventDefault();
    const cleanedTags = normalizeTags(customerForm.tags);
    if (customerForm.id) {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerForm.id
            ? {
                ...c,
                name: customerForm.name.trim(),
                phone: customerForm.phone.trim(),
                tags: cleanedTags
              }
            : c
        )
      );
      showToast('Customer details updated.');
    } else {
      setCustomers((prev) => [
        ...prev,
        {
          id: `C-${Date.now().toString().slice(-6)}`,
          name: customerForm.name.trim(),
          phone: customerForm.phone.trim(),
          tags: cleanedTags
        }
      ]);
      showToast('New customer added.');
    }
    setShowCustomerModal(false);
  };

  const confirmDeleteAction = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.type === 'product') {
      setInventory((prev) => prev.filter((i) => i.id !== deleteConfirm.id));
      setCart((prev) => prev.filter((c) => c.id !== deleteConfirm.id));
      showToast(`Deleted product "${deleteConfirm.name}".`);
    } else if (deleteConfirm.type === 'customer') {
      setCustomers((prev) => prev.filter((c) => c.id !== deleteConfirm.id));
      showToast(`Deleted customer "${deleteConfirm.name}".`);
    } else if (deleteConfirm.type === 'category') {
      setCategories((prev) => prev.filter((c) => c.id !== deleteConfirm.id));
      setInventory((prev) =>
        prev.map((item) => (item.categoryId === deleteConfirm.id ? { ...item, categoryId: '' } : item))
      );
      if (inventoryCategoryFilter === deleteConfirm.id) setInventoryCategoryFilter('all');
      if (posCategoryFilter === deleteConfirm.id) setPosCategoryFilter('all');
      if (topProductsCategory === deleteConfirm.id) setTopProductsCategory('all');
      showToast(`Deleted category "${deleteConfirm.name}".`);
    }
    setDeleteConfirm(null);
  };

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

    const item = inventory.find((i) => i.barcode.toLowerCase() === code.toLowerCase());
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

  const handleCheckout = () => {
    if (cart.length === 0 || isProcessingCheckout) return;

    // Validate live shop stock before processing (prevents negative stock)
    for (const cartItem of cart) {
      const liveItem = inventory.find((i) => i.id === cartItem.id);
      if (!liveItem || liveItem.shopStock < cartItem.qty) {
        setPosError(
          `Insufficient shop stock for "${cartItem.name}". Available: ${liveItem ? liveItem.shopStock : 0}.`
        );
        return;
      }
    }

    setIsProcessingCheckout(true);

    let saleTotal = 0;
    let saleCost = 0;
    cart.forEach((cartItem) => {
      saleTotal += cartItem.price * cartItem.qty;
      saleCost += cartItem.cost * cartItem.qty;
    });

    const invoiceId = `INV-${Date.now().toString().slice(-6)}`;

    // Deduct from Shop Stock immutably & log stock movements
    setInventory((prev) =>
      prev.map((item) => {
        const cartItem = cart.find((c) => c.id === item.id);
        if (cartItem) {
          const newShop = Math.max(0, item.shopStock - cartItem.qty);
          logStockMovement({
            productId: item.id,
            productName: item.name,
            type: 'SALE',
            qtyChange: `-${cartItem.qty} Shop`,
            godownAfter: item.godownStock,
            shopAfter: newShop,
            note: `POS Sale (${invoiceId})`
          });
          return { ...item, shopStock: newShop };
        }
        return item;
      })
    );

    // Sync Customer & Flavor Tags
    const trimmedPhone = posCustomerPhone.trim();
    const trimmedName = posCustomerName.trim();
    let currentCustomer = trimmedPhone ? customers.find((c) => c.phone === trimmedPhone) : null;

    const saleTags = cart
      .map((item) => item.tags)
      .filter(Boolean)
      .join(', ');

    if (!currentCustomer && trimmedPhone) {
      currentCustomer = {
        id: `C-${Date.now().toString().slice(-6)}`,
        name: trimmedName || 'Walk-in Customer',
        phone: trimmedPhone,
        tags: normalizeTags(saleTags)
      };
      setCustomers((prev) => [...prev, currentCustomer]);
    } else if (currentCustomer) {
      const mergedTags = normalizeTags(`${currentCustomer.tags || ''}, ${saleTags}`);
      const updatedCustomer = {
        ...currentCustomer,
        name: trimmedName || currentCustomer.name,
        tags: mergedTags
      };
      currentCustomer = updatedCustomer;
      setCustomers((prev) =>
        prev.map((c) => (c.id === updatedCustomer.id ? updatedCustomer : c))
      );
    } else {
      currentCustomer = {
        id: 'WALKIN',
        name: trimmedName || 'Walk-in Customer',
        phone: '',
        tags: ''
      };
    }

    const saleRecord = {
      id: invoiceId,
      date: new Date().toISOString(),
      customer: currentCustomer,
      items: cart.map((c) => ({ ...c })),
      total: saleTotal,
      profit: saleTotal - saleCost
    };

    setSalesHistory((prev) => [saleRecord, ...prev]);
    setCurrentInvoice(saleRecord);

    setCart([]);
    setPosCustomerPhone('');
    setPosCustomerName('');
    setPosError('');
    setIsProcessingCheckout(false);
    showToast(`Sale ${saleRecord.id} completed!`);
    setActiveTab('invoice');
  };

  // --- REUSABLE UI BADGES ---
  const CategoryBadge = ({ categoryId }) => {
    const cat = getCategoryInfo(categoryId);
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
        style={{
          backgroundColor: `${cat.color}14`,
          borderColor: `${cat.color}33`,
          color: cat.color
        }}
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cat.color }} />
        <span>{cat.name}</span>
      </span>
    );
  };

  const StockStatusBadge = ({ item }) => {
    const status = getStockStatus(item);
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${status.badgeClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} />
        <span>{status.label}</span>
      </span>
    );
  };

  // ============================================================================
  // RENDER: FULL-SCREEN MINIMAL LIGHT LOGIN EXPERIENCE (NO CARD)
  // ============================================================================

  if (isAuthenticated && dataPhase !== 'ready') {
    return (
      <div className="min-h-screen bg-[#fbfaf8] flex items-center justify-center p-6 font-sans">
        <div className="max-w-sm w-full text-center">
          {dataPhase === 'error' ? (
            <>
              <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 text-xl font-semibold">
                !
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Can't load your data</h2>
              <p className="mt-2 text-sm text-slate-600">{loadError}</p>
              <div className="mt-6 flex flex-col space-y-2">
                <button
                  onClick={retryLoad}
                  className="w-full bg-slate-900 text-white text-sm font-medium py-3 rounded-xl hover:bg-slate-800 transition-colors"
                >
                  Try again
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full text-sm font-medium py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-white transition-colors"
                >
                  Log out
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mx-auto mb-4 w-10 h-10 rounded-full border-2 border-slate-200 border-t-slate-800 animate-spin" />
              <p className="text-sm text-slate-600">Loading your data from the database…</p>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="relative min-h-[100dvh] lg:h-screen w-full bg-[#fbfaf8] text-stone-800 font-sans font-light overflow-x-hidden lg:overflow-hidden flex flex-col lg:block selection:bg-amber-200/60 selection:text-stone-900">
        {/* Desktop Full-Viewport Light Incense Hero */}
        <div className="hidden lg:block absolute inset-0 z-0">
          <IncenseHeroCanvas isMobile={false} />
          {/* Soft ivory readability veil on the right side */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(251,250,248,0.04) 0%, rgba(251,250,248,0.35) 48%, rgba(251,250,248,0.88) 72%, rgba(251,250,248,0.97) 100%)'
            }}
          />
        </div>

        {/* Mobile / Tablet Dedicated Top Visual Composition */}
        <div className="relative lg:hidden w-full h-[36vh] min-h-[220px] max-h-[340px] shrink-0 overflow-hidden">
          <IncenseHeroCanvas isMobile={true} />
          <div
            className="absolute inset-x-0 bottom-0 h-20 pointer-events-none"
            style={{
              background: 'linear-gradient(to top, #fbfaf8 0%, rgba(251,250,248,0) 100%)'
            }}
          />
          <div className="absolute top-5 left-5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg border border-amber-700/20 bg-white/70 backdrop-blur-xs flex items-center justify-center text-amber-800">
              <span className="font-serif italic font-normal text-base">Om</span>
            </div>
            <span className="text-[11px] uppercase tracking-[0.24em] text-stone-500 font-normal">
              Sacred Fragrances
            </span>
          </div>
        </div>

        {/* Main Full-Screen Composition Grid */}
        <div className="relative z-10 flex-1 lg:h-full w-full max-w-[1600px] mx-auto flex flex-col lg:flex-row">
          {/* Desktop Left Minimal Editorial Zone */}
          <div className="hidden lg:flex lg:w-[56%] xl:w-[58%] flex-col justify-between p-12 xl:p-16 pointer-events-none">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl border border-stone-300/70 bg-white/70 backdrop-blur-xs flex items-center justify-center text-amber-800">
                <span className="font-serif italic font-normal text-xl">Om</span>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.26em] text-stone-700 font-normal">
                  Om Agarbatti
                </p>
                <p className="text-[11px] text-stone-400 tracking-wide font-light">
                  Pure Indian Fragrances • Wholesale &amp; Retail
                </p>
              </div>
            </div>

            <div className="max-w-sm space-y-2">
              <p className="text-[11px] uppercase tracking-[0.28em] text-amber-700/75 font-normal">
                Crafted for Clarity
              </p>
              <p className="text-sm text-stone-500 leading-relaxed font-light">
                Unified godown &amp; retail stock control, rapid POS billing, and real-time
                sales intelligence in one calm workspace.
              </p>
            </div>
          </div>

          {/* Right / Bottom Cardless Minimal Light Login Interface */}
          <div className="w-full lg:w-[44%] xl:w-[42%] flex-1 flex flex-col justify-center px-6 sm:px-10 md:px-16 lg:px-12 xl:px-20 pb-10 pt-2 lg:py-12">
            <div className="w-full max-w-md mx-auto lg:mx-0">
              {/* Minimal Brand Title Header */}
              <div className="mb-9 sm:mb-10">
                <div className="inline-flex items-center gap-2.5 mb-3.5">
                  <span className="h-px w-6 bg-amber-700/40" />
                  <span className="text-[11px] uppercase tracking-[0.28em] text-stone-500 font-normal">
                    Workspace Portal
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl xl:text-[34px] font-light tracking-[0.06em] text-stone-800">
                  OM AGARBATTI CRM
                </h1>
                <p className="text-sm text-stone-500 mt-2 font-light tracking-wide">
                  Inventory Management &amp; Business Intelligence
                </p>
              </div>

              {/* Cardless Minimal Light Form */}
              <form onSubmit={handleMainLogin} className="space-y-6">
                {loginError && (
                  <div
                    role="alert"
                    className="bg-rose-50/90 border border-rose-200/80 text-rose-700 px-4 py-3 rounded-xl text-sm font-normal flex items-center gap-2.5"
                  >
                    <AlertCircle size={16} className="text-rose-500 shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}

                {/* Username Field */}
                <div className="space-y-2">
                  <label
                    htmlFor="crm-username"
                    className="block text-[11px] font-normal uppercase tracking-[0.2em] text-stone-500"
                  >
                    Username
                  </label>
                  <div className="relative group">
                    <User
                      size={17}
                      strokeWidth={1.5}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400 group-focus-within:text-amber-700 transition-colors"
                    />
                    <input
                      id="crm-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={loginUsername}
                      onChange={(e) => {
                        setLoginUsername(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      placeholder="Enter your username"
                      className="w-full pl-11 pr-4 py-3.5 bg-white/75 hover:bg-white focus:bg-white border border-stone-200/90 focus:border-amber-600/50 rounded-xl outline-none text-stone-800 placeholder:text-stone-400 text-base sm:text-sm font-light tracking-wide transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Password Field with Show / Hide Toggle */}
                <div className="space-y-2">
                  <label
                    htmlFor="crm-password"
                    className="block text-[11px] font-normal uppercase tracking-[0.2em] text-stone-500"
                  >
                    Password
                  </label>
                  <div className="relative group">
                    <Lock
                      size={17}
                      strokeWidth={1.5}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400 group-focus-within:text-amber-700 transition-colors"
                    />
                    <input
                      id="crm-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      placeholder="Enter your password"
                      className="w-full pl-11 pr-12 py-3.5 bg-white/75 hover:bg-white focus:bg-white border border-stone-200/90 focus:border-amber-600/50 rounded-xl outline-none text-stone-800 placeholder:text-stone-400 text-base sm:text-sm font-light tracking-wide transition-all shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-stone-400 hover:text-stone-700 transition-colors rounded-lg"
                      aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    >
                      {showLoginPassword ? (
                        <EyeOff size={17} strokeWidth={1.5} />
                      ) : (
                        <Eye size={17} strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Minimal Sign In Button with Loading State */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className={`w-full py-3.5 px-6 rounded-xl font-normal text-sm tracking-[0.08em] flex items-center justify-center gap-2.5 transition-all duration-200 ${
                      isLoggingIn
                        ? 'bg-stone-300 text-stone-600 cursor-wait'
                        : 'bg-stone-800 hover:bg-stone-900 active:scale-[0.99] text-[#fbfaf8] shadow-sm'
                    }`}
                  >
                    {isLoggingIn ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        <span>Signing In...</span>
                      </>
                    ) : (
                      <span>Sign In to Workspace</span>
                    )}
                  </button>
                </div>
              </form>

              {/* Subtle Minimal Footer */}
              <div className="mt-10 pt-6 border-t border-stone-200/80 flex items-center justify-between text-xs font-light text-stone-400">
                <span>Secure Cloud Session</span>
                <span>OM CRM Enterprise</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: POINT OF SALE (POS)
  // ============================================================================

  const renderPOS = () => {
    const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const totalItemsCount = cart.reduce((sum, item) => sum + item.qty, 0);

    const filteredPosProducts = inventory.filter((item) => {
      if (posCategoryFilter !== 'all' && (item.categoryId || '') !== posCategoryFilter) {
        return false;
      }
      const q = posSearchQuery.trim().toLowerCase();
      if (!q) return true;
      const catName = getCategoryInfo(item.categoryId).name.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        catName.includes(q) ||
        (item.tags && item.tags.toLowerCase().includes(q))
      );
    });

    return (
      <div className="flex flex-col lg:flex-row gap-6 lg:h-full">
        {/* Left Column: Customer Capture, Scanner, Filters & Product Grid */}
        <div className="flex-1 flex flex-col space-y-4 min-h-0">
          {/* Express Customer Capture */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Users size={16} />
                </div>
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Express Customer Entry
                </h3>
              </div>
              {matchedPosCustomer && (
                <span className="inline-flex items-center space-x-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold px-2.5 py-1 rounded-full">
                  <CheckCircle2 size={13} />
                  <span>Returning Buyer</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Mobile Number (Auto-fills returning buyer)
                </label>
                <input
                  type="tel"
                  value={posCustomerPhone}
                  onChange={(e) => handlePosPhoneChange(e.target.value)}
                  placeholder="Enter 10-digit mobile number..."
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={posCustomerName}
                  onChange={(e) => setPosCustomerName(e.target.value)}
                  placeholder="Customer name (optional)"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 focus:bg-white transition-colors"
                />
              </div>
            </div>

            {matchedPosCustomer && matchedPosCustomer.tags && (
              <div className="mt-3 flex items-center flex-wrap gap-1.5 text-xs text-slate-600">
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

          {/* Barcode Scanner, Search & Category Pills */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 space-y-3">
            <form onSubmit={handleBarcodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <ScanLine
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-indigo-600"
                  size={19}
                />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  value={posBarcode}
                  onChange={(e) => setPosBarcode(e.target.value)}
                  placeholder="Scan or type Barcode & press Enter (e.g. 8901001)..."
                  className="w-full pl-11 pr-4 py-2.5 border-2 border-indigo-100 focus:border-indigo-600 rounded-xl outline-none text-sm font-medium"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors text-sm shrink-0"
              >
                Scan / Add
              </button>
            </form>

            {posError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-sm flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{posError}</span>
                </div>
                <button
                  onClick={() => setPosError('')}
                  className="text-rose-500 hover:text-rose-700 p-0.5"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  type="text"
                  value={posSearchQuery}
                  onChange={(e) => setPosSearchQuery(e.target.value)}
                  placeholder="Search products by name, category or flavor..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                />
              </div>
              <select
                value={posCategoryFilter}
                onChange={(e) => setPosCategoryFilter(e.target.value)}
                className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Categories ({inventory.length})</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Product Grid with Complete Stock Visibility */}
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 pb-2">
              {filteredPosProducts.length === 0 ? (
                <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
                  No matching products found.
                </div>
              ) : (
                filteredPosProducts.map((item) => {
                  const inCart = cart.find((c) => c.id === item.id);
                  const totalStock = getTotalStock(item);
                  const outOfShopStock = item.shopStock <= 0;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addToCart(item)}
                      className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                        outOfShopStock
                          ? 'bg-slate-50 border-slate-200 opacity-75 hover:border-rose-300'
                          : inCart
                          ? 'bg-indigo-50/40 border-indigo-500 shadow-sm'
                          : 'bg-white border-slate-200/80 hover:border-indigo-400 hover:shadow-md'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <CategoryBadge categoryId={item.categoryId} />
                          <StockStatusBadge item={item} />
                        </div>

                        <h4 className="font-semibold text-slate-800 text-sm leading-snug">
                          {item.name}
                        </h4>
                        <p className="text-xs font-mono text-slate-400 mt-0.5">#{item.barcode}</p>

                        {/* Complete Stock Breakdown on POS Card */}
                        <div className="grid grid-cols-3 gap-1.5 mt-3 bg-slate-50 rounded-xl p-2 border border-slate-100 text-center">
                          <div>
                            <div className="text-[10px] uppercase font-semibold text-slate-400">
                              Shop
                            </div>
                            <div
                              className={`text-xs font-bold ${
                                item.shopStock <= 0
                                  ? 'text-rose-600'
                                  : item.shopStock <= LOW_STOCK_SHOP_THRESHOLD
                                  ? 'text-amber-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {item.shopStock}
                            </div>
                          </div>
                          <div className="border-x border-slate-200">
                            <div className="text-[10px] uppercase font-semibold text-slate-400">
                              Godown
                            </div>
                            <div className="text-xs font-bold text-slate-700">
                              {item.godownStock}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] uppercase font-semibold text-slate-400">
                              Total
                            </div>
                            <div className="text-xs font-bold text-indigo-600">{totalStock}</div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-base font-bold text-slate-900">
                          {formatCurrency(item.price)}
                        </span>
                        {inCart ? (
                          <span className="text-xs font-bold bg-indigo-600 text-white px-2.5 py-1 rounded-lg">
                            In Bill: {inCart.qty}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-indigo-600">+ Add to Bill</span>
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
        <div className="w-full lg:w-96 bg-white rounded-2xl shadow-sm border border-slate-200/80 flex flex-col shrink-0 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center space-x-2">
              <ShoppingCart size={19} className="text-indigo-600" />
              <h3 className="font-bold text-slate-800">Current Bill</h3>
              <span className="text-xs font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                {totalItemsCount} units
              </span>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="text-xs text-rose-600 hover:underline font-medium"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-56">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 py-12">
                <ScanLine size={40} className="mb-3 opacity-30" />
                <p className="text-sm font-medium text-slate-600">Bill is empty</p>
                <p className="text-xs text-slate-400 mt-1 text-center max-w-xs">
                  Scan a barcode or click any product on the left to add items to the invoice.
                </p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200/60 gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800 text-sm truncate">{item.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatCurrency(item.price)} × {item.qty} ={' '}
                      <span className="font-semibold text-slate-800">
                        {formatCurrency(item.price * item.qty)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    <button
                      onClick={() => updateCartQty(item.id, -1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-7 text-center text-sm font-bold text-slate-800">
                      {item.qty}
                    </span>
                    <button
                      onClick={() => updateCartQty(item.id, 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      onClick={() => removeFromCart(item.id)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg ml-1"
                      title="Remove item"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-5 border-t border-slate-200 bg-slate-50/70 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Customer</span>
                <span className="font-medium text-slate-800 truncate max-w-44">
                  {posCustomerName || posCustomerPhone || 'Walk-in Customer'}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Total Units</span>
                <span className="font-medium text-slate-800">{totalItemsCount}</span>
              </div>
              <div className="flex justify-between items-center pt-2.5 border-t border-slate-200">
                <span className="text-base font-bold text-slate-800">Grand Total</span>
                <span className="text-2xl font-extrabold text-indigo-600">
                  {formatCurrency(cartTotal)}
                </span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={cart.length === 0 || isProcessingCheckout}
              className={`w-full py-3.5 rounded-xl font-bold text-white flex items-center justify-center space-x-2 transition-all shadow-sm ${
                cart.length === 0 || isProcessingCheckout
                  ? 'bg-slate-300 cursor-not-allowed shadow-none'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <CheckCircle2 size={19} />
              <span>
                {isProcessingCheckout ? 'Processing...' : 'Complete Sale & Generate Invoice'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER: INVENTORY MANAGEMENT (CATEGORIES, FILTERS, SORT, STOCK HISTORY)
  // ============================================================================

  const renderInventory = () => {
    const filteredInventory = inventory
      .filter((item) => {
        if (inventoryCategoryFilter !== 'all' && (item.categoryId || '') !== inventoryCategoryFilter) {
          return false;
        }
        if (inventoryStatusFilter !== 'all') {
          const status = getStockStatus(item);
          if (status.key !== inventoryStatusFilter) return false;
        }
        const q = inventorySearchQuery.trim().toLowerCase();
        if (!q) return true;
        const catName = getCategoryInfo(item.categoryId).name.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.barcode.toLowerCase().includes(q) ||
          catName.includes(q) ||
          (item.tags && item.tags.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (inventorySortBy === 'highest_stock') return getTotalStock(b) - getTotalStock(a);
        if (inventorySortBy === 'lowest_stock') return getTotalStock(a) - getTotalStock(b);
        if (inventorySortBy === 'highest_sales') {
          return (allTimeProductSalesMap[b.id]?.qty || 0) - (allTimeProductSalesMap[a.id]?.qty || 0);
        }
        if (inventorySortBy === 'highest_profit') {
          return (b.price - b.cost) - (a.price - a.cost);
        }
        return 0;
      });

    const selectedPurchaseItem = inventory.find((i) => i.id === purchaseForm.itemId);
    const selectedTransferItem = inventory.find((i) => i.id === transferForm.itemId);

    return (
      <div className="space-y-6">
        {/* Header & Primary Action Buttons */}
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Inventory & Stock Control
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Real-time Godown & Shop stock visibility, category management, purchases & transfers.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 w-full xl:w-auto">
            <button
              onClick={() => {
                setCategoryError('');
                setCategoryForm({
                  id: '',
                  name: '',
                  color: CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length]
                });
                setShowCategoryModal(true);
              }}
              className="flex-1 sm:flex-none inline-flex justify-center items-center gap-1.5 bg-white border border-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl hover:bg-slate-50 transition-colors text-sm font-semibold shadow-sm"
            >
              <FolderPlus size={16} className="text-indigo-600" />
              <span>Categories ({categories.length})</span>
            </button>
            <button
              onClick={() => {
                setProductForm({
                  id: '',
                  barcode: '',
                  name: '',
                  categoryId: categories[0]?.id || '',
                  tags: '',
                  price: '',
                  cost: '',
                  godownStock: '0',
                  shopStock: '0'
                });
                setShowProductModal(true);
              }}
              className="flex-1 sm:flex-none inline-flex justify-center items-center gap-1.5 bg-emerald-600 text-white px-4 py-2.5 rounded-xl hover:bg-emerald-700 transition-colors text-sm font-semibold shadow-sm"
            >
              <Plus size={16} />
              <span>New Product</span>
            </button>
            <button
              onClick={() => {
                setPurchaseForm({ itemId: '', qty: '', cost: '' });
                setShowPurchaseModal(true);
              }}
              className="flex-1 sm:flex-none inline-flex justify-center items-center gap-1.5 bg-indigo-600 text-white px-4 py-2.5 rounded-xl hover:bg-indigo-700 transition-colors text-sm font-semibold shadow-sm"
            >
              <Warehouse size={16} />
              <span>Add Purchase</span>
            </button>
            <button
              onClick={() => {
                setTransferError('');
                setTransferForm({ itemId: '', qty: '' });
                setShowTransferModal(true);
              }}
              className="flex-1 sm:flex-none inline-flex justify-center items-center gap-1.5 bg-amber-500 text-white px-4 py-2.5 rounded-xl hover:bg-amber-600 transition-colors text-sm font-semibold shadow-sm"
            >
              <ArrowRightLeft size={16} />
              <span>Transfer Stock</span>
            </button>
          </div>
        </div>

        {/* Inventory KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Total Products</p>
            <p className="text-xl font-bold text-slate-900 mt-1">{inventoryStats.totalProducts}</p>
            <p className="text-xs text-slate-400 mt-0.5">{categories.length} categories</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Godown Stock</p>
            <p className="text-xl font-bold text-amber-600 mt-1">
              {inventoryStats.totalGodownStock.toLocaleString()}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Warehouse units</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Shop Stock</p>
            <p className="text-xl font-bold text-emerald-600 mt-1">
              {inventoryStats.totalShopStock.toLocaleString()}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Ready for POS</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Total Available</p>
            <p className="text-xl font-bold text-indigo-600 mt-1">
              {inventoryStats.totalAvailableStock.toLocaleString()}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">Godown + Shop</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Inventory Value</p>
            <p className="text-xl font-bold text-slate-900 mt-1">
              {formatCurrency(inventoryStats.totalCostValue)}
            </p>
            <p className="text-xs text-emerald-600 font-medium mt-0.5">
              Retail: {formatCurrency(inventoryStats.totalRetailValue)}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Stock Alerts</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-bold text-amber-600">
                {inventoryStats.lowStockCount}
              </span>
              <span className="text-xs text-slate-400">low</span>
              <span className="text-slate-300">/</span>
              <span className="text-xl font-bold text-rose-600">
                {inventoryStats.outOfStockCount}
              </span>
              <span className="text-xs text-slate-400">out</span>
            </div>
            <p className="text-xs text-emerald-600 mt-0.5">
              {inventoryStats.inStockCount} healthy SKUs
            </p>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              size={17}
            />
            <input
              type="text"
              placeholder="Search by product name, barcode, category or flavor..."
              value={inventorySearchQuery}
              onChange={(e) => setInventorySearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
            <select
              value={inventoryCategoryFilter}
              onChange={(e) => setInventoryCategoryFilter(e.target.value)}
              className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
              <option value="">Uncategorized</option>
            </select>

            <select
              value={inventoryStatusFilter}
              onChange={(e) => setInventoryStatusFilter(e.target.value)}
              className="px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Stock Status</option>
              <option value="in">In Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </select>

            <div className="relative">
              <ArrowUpDown
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <select
                value={inventorySortBy}
                onChange={(e) => setInventorySortBy(e.target.value)}
                className="pl-9 pr-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="default">Sort: Default</option>
                <option value="highest_stock">Highest Total Stock</option>
                <option value="lowest_stock">Lowest Total Stock</option>
                <option value="highest_sales">Most Sold (Units)</option>
                <option value="highest_profit">Highest Profit / Unit</option>
              </select>
            </div>
          </div>
        </div>

        {/* Inventory Data Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Product & Category
                  </th>
                  <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Price / Cost / Margin
                  </th>
                  <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 text-center">
                    Godown
                  </th>
                  <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 text-center">
                    Shop
                  </th>
                  <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 text-center">
                    Total Stock
                  </th>
                  <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 text-center">
                    Status
                  </th>
                  <th className="py-3.5 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Stock Value
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-slate-500 text-center">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="py-12 text-center text-slate-500 text-sm">
                      No products match your current search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((item) => {
                    const total = getTotalStock(item);
                    const profitPerUnit = item.price - item.cost;
                    const stockCostVal = total * item.cost;
                    const soldQty = allTimeProductSalesMap[item.id]?.qty || 0;

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-800 text-sm">
                                {item.name}
                              </div>
                              <div className="flex items-center flex-wrap gap-2 mt-1">
                                <span className="font-mono text-xs text-slate-400">
                                  #{item.barcode}
                                </span>
                                <CategoryBadge categoryId={item.categoryId} />
                                {soldQty > 0 && (
                                  <span className="text-xs text-slate-500">
                                    • {soldQty} sold
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="text-sm font-bold text-slate-900">
                            {formatCurrency(item.price)}
                          </div>
                          <div className="text-xs text-slate-400">
                            Cost: {formatCurrency(item.cost)}
                          </div>
                          <div className="text-xs font-semibold text-emerald-600">
                            +{formatCurrency(profitPerUnit)}/unit
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold text-sm">
                            {item.godownStock}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg font-semibold text-sm ${
                              item.shopStock <= 0
                                ? 'bg-rose-50 text-rose-700'
                                : item.shopStock <= LOW_STOCK_SHOP_THRESHOLD
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {item.shopStock}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-900 text-sm">
                          {total}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <StockStatusBadge item={item} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="text-sm font-semibold text-slate-800">
                            {formatCurrency(stockCostVal)}
                          </div>
                          <div className="text-xs text-slate-400">
                            MRP: {formatCurrency(total * item.price)}
                          </div>
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex justify-center items-center space-x-1">
                            <button
                              onClick={() => setSelectedProductDetail(item)}
                              className="text-indigo-600 hover:bg-indigo-50 p-1.5 rounded-lg"
                              title="Product Details & Stock History"
                            >
                              <Eye size={16} />
                            </button>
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
                                  categoryId: item.categoryId || '',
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
                              className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg"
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

        {/* Category Management Modal */}
        {showCategoryModal && (
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/70">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Product Categories</h3>
                  <p className="text-xs text-slate-500">
                    Create, rename, or remove custom categories for your catalog.
                  </p>
                </div>
                <button
                  onClick={() => setShowCategoryModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <form onSubmit={handleSaveCategory} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      {categoryForm.id ? 'Edit Category' : 'Add New Category'}
                    </span>
                    {categoryForm.id && (
                      <button
                        type="button"
                        onClick={() =>
                          setCategoryForm({ id: '', name: '', color: CATEGORY_COLORS[0] })
                        }
                        className="text-xs text-indigo-600 hover:underline font-medium"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  {categoryError && (
                    <div className="text-xs text-rose-600 font-medium">{categoryError}</div>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={categoryForm.name}
                      onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                      placeholder="e.g. Floral Agarbatti, Sambrani Cups..."
                      className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors"
                    >
                      {categoryForm.id ? 'Update' : 'Add'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-xs text-slate-500">Badge Color:</span>
                    <div className="flex gap-1.5">
                      {CATEGORY_COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setCategoryForm({ ...categoryForm, color })}
                          className={`w-6 h-6 rounded-full transition-transform ${
                            categoryForm.color === color
                              ? 'ring-2 ring-offset-2 ring-slate-800 scale-110'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: color }}
                          aria-label={`Select color ${color}`}
                        />
                      ))}
                    </div>
                  </div>
                </form>

                {/* Existing Categories List */}
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {categories.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-6">
                      No categories created yet.
                    </p>
                  ) : (
                    categories.map((cat) => {
                      const prodCount = inventory.filter((i) => i.categoryId === cat.id).length;
                      const catStock = inventory
                        .filter((i) => i.categoryId === cat.id)
                        .reduce((sum, i) => sum + getTotalStock(i), 0);

                      return (
                        <div
                          key={cat.id}
                          className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <div>
                              <p className="text-sm font-semibold text-slate-800">{cat.name}</p>
                              <p className="text-xs text-slate-500">
                                {prodCount} product{prodCount === 1 ? '' : 's'} • {catStock} total
                                units
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() =>
                                setCategoryForm({ id: cat.id, name: cat.name, color: cat.color })
                              }
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                              title="Edit Category"
                            >
                              <Edit size={15} />
                            </button>
                            <button
                              onClick={() =>
                                setDeleteConfirm({
                                  type: 'category',
                                  id: cat.id,
                                  name: cat.name
                                })
                              }
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                              title="Delete Category"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Product Details & Stock History Modal */}
        {selectedProductDetail && (() => {
          const liveProduct =
            inventory.find((i) => i.id === selectedProductDetail.id) || selectedProductDetail;
          const total = getTotalStock(liveProduct);
          const profitUnit = liveProduct.price - liveProduct.cost;
          const marginPct =
            liveProduct.price > 0 ? Math.round((profitUnit / liveProduct.price) * 100) : 0;
          const salesStats = allTimeProductSalesMap[liveProduct.id] || {
            qty: 0,
            revenue: 0,
            profit: 0
          };
          const productLogs = stockHistory.filter((h) => h.productId === liveProduct.id);

          return (
            <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-start bg-slate-50/70">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-bold text-slate-900">{liveProduct.name}</h3>
                      <StockStatusBadge item={liveProduct} />
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-mono text-xs text-slate-500">
                        Barcode: {liveProduct.barcode}
                      </span>
                      <CategoryBadge categoryId={liveProduct.categoryId} />
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedProductDetail(null)}
                    className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="p-6 overflow-y-auto space-y-6">
                  {/* Stock Visibility Cards */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-center">
                      <p className="text-xs font-semibold text-amber-800">Godown Stock</p>
                      <p className="text-2xl font-extrabold text-amber-700 mt-1">
                        {liveProduct.godownStock}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-center">
                      <p className="text-xs font-semibold text-emerald-800">Shop Stock</p>
                      <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                        {liveProduct.shopStock}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-center">
                      <p className="text-xs font-semibold text-indigo-800">Total Available</p>
                      <p className="text-2xl font-extrabold text-indigo-700 mt-1">{total}</p>
                    </div>
                  </div>

                  {/* Financial & Sales Performance Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
                      <p className="text-xs text-slate-500">Cost / Selling</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">
                        {formatCurrency(liveProduct.cost)} / {formatCurrency(liveProduct.price)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
                      <p className="text-xs text-slate-500">Profit / Unit</p>
                      <p className="text-sm font-bold text-emerald-600 mt-0.5">
                        {formatCurrency(profitUnit)} ({marginPct}%)
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
                      <p className="text-xs text-slate-500">Inventory Value</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">
                        {formatCurrency(total * liveProduct.cost)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
                      <p className="text-xs text-slate-500">All-Time Sold</p>
                      <p className="text-sm font-bold text-indigo-600 mt-0.5">
                        {salesStats.qty} units ({formatCurrency(salesStats.revenue)})
                      </p>
                    </div>
                  </div>

                  {/* Stock Movement History */}
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <History size={16} className="text-indigo-600" />
                      <h4 className="text-sm font-bold text-slate-800">Stock Movement History</h4>
                    </div>

                    {productLogs.length === 0 ? (
                      <div className="text-center py-8 bg-slate-50 rounded-xl border border-slate-200/60 text-xs text-slate-500">
                        No stock movements logged yet for this product. Purchases, transfers, and
                        POS sales will appear here automatically.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {productLogs.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/60 text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${
                                    log.type === 'PURCHASE'
                                      ? 'bg-indigo-100 text-indigo-700'
                                      : log.type === 'TRANSFER'
                                      ? 'bg-amber-100 text-amber-800'
                                      : log.type === 'SALE'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {log.type}
                                </span>
                                <span className="font-semibold text-slate-800">{log.note}</span>
                              </div>
                              <p className="text-slate-400 mt-1">
                                {new Date(log.date).toLocaleString()}
                              </p>
                            </div>
                            <div className="text-right shrink-0 ml-3">
                              <div className="font-bold text-slate-800">{log.qtyChange}</div>
                              <div className="text-[11px] text-slate-500">
                                G:{log.godownAfter} | S:{log.shopAfter}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Purchase Modal (Wholesaler -> Godown) with Live Stock Visibility */}
        {showPurchaseModal && (
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 border border-slate-200">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-900">Add Stock Purchase (→ Godown)</h3>
                <button
                  onClick={() => setShowPurchaseModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handlePurchase} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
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
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  >
                    <option value="">-- Choose Product --</option>
                    {inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (G: {i.godownStock} | S: {i.shopStock} | Total: {getTotalStock(i)})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedPurchaseItem && (
                  <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200/70 text-center">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Godown</p>
                      <p className="text-sm font-bold text-amber-600">
                        {selectedPurchaseItem.godownStock}
                        {Number(purchaseForm.qty) > 0 && (
                          <span className="text-emerald-600">
                            {' '}
                            → {selectedPurchaseItem.godownStock + Number(purchaseForm.qty)}
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Shop</p>
                      <p className="text-sm font-bold text-slate-700">
                        {selectedPurchaseItem.shopStock}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Total</p>
                      <p className="text-sm font-bold text-indigo-600">
                        {getTotalStock(selectedPurchaseItem) + (Number(purchaseForm.qty) || 0)}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Purchased Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={purchaseForm.qty}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, qty: e.target.value })}
                    placeholder="Enter units purchased from wholesaler"
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Unit Cost Price (₹) — Optional Update
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={purchaseForm.cost}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, cost: e.target.value })}
                    placeholder="Update wholesale cost if changed"
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  />
                </div>

                <div className="pt-2 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowPurchaseModal(false)}
                    className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-medium text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 text-sm"
                  >
                    Add to Godown
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Transfer Modal (Godown -> Shop) with Live Stock Preview */}
        {showTransferModal && (
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 border border-slate-200">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-900">Transfer Stock (Godown → Shop)</h3>
                <button
                  onClick={() => {
                    setShowTransferModal(false);
                    setTransferError('');
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleTransfer} className="space-y-4">
                {transferError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2.5 rounded-xl text-sm flex items-center space-x-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{transferError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Select Product
                  </label>
                  <select
                    required
                    value={transferForm.itemId}
                    onChange={(e) => {
                      setTransferError('');
                      setTransferForm({ ...transferForm, itemId: e.target.value });
                    }}
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-amber-500 text-sm"
                  >
                    <option value="">-- Choose Product --</option>
                    {inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Godown: {i.godownStock} | Shop: {i.shopStock} | Total:{' '}
                        {getTotalStock(i)})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedTransferItem && (
                  <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200/70 text-center">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Godown</p>
                      <p className="text-sm font-bold text-amber-600">
                        {selectedTransferItem.godownStock}
                        {Number(transferForm.qty) > 0 && (
                          <span className="text-slate-600">
                            {' '}
                            → {selectedTransferItem.godownStock - Number(transferForm.qty)}
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Shop</p>
                      <p className="text-sm font-bold text-emerald-600">
                        {selectedTransferItem.shopStock}
                        {Number(transferForm.qty) > 0 && (
                          <span className="text-emerald-700">
                            {' '}
                            → {selectedTransferItem.shopStock + Number(transferForm.qty)}
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Total</p>
                      <p className="text-sm font-bold text-indigo-600">
                        {getTotalStock(selectedTransferItem)}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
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
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-amber-500 text-sm"
                  />
                </div>

                <div className="pt-2 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowTransferModal(false);
                      setTransferError('');
                    }}
                    className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-medium text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-amber-500 text-white font-semibold rounded-xl hover:bg-amber-600 text-sm"
                  >
                    Transfer Stock
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Product Add/Edit Modal with Category Dropdown */}
        {showProductModal && (
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 border border-slate-200 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-900">
                  {productForm.id ? 'Edit Product' : 'Add New Product'}
                </h3>
                <button
                  onClick={() => setShowProductModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleSaveProduct} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="e.g. Om Royal Rose Agarbatti"
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Category
                  </label>
                  <select
                    value={productForm.categoryId}
                    onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm bg-white"
                  >
                    <option value="">-- Uncategorized --</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Barcode
                    </label>
                    <input
                      type="text"
                      required
                      value={productForm.barcode}
                      onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                      placeholder="8901007"
                      className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Flavor / Tags
                    </label>
                    <input
                      type="text"
                      value={productForm.tags}
                      onChange={(e) => setProductForm({ ...productForm, tags: e.target.value })}
                      placeholder="rose, floral"
                      className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Selling Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={productForm.price}
                      onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                      className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Cost Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={productForm.cost}
                      onChange={(e) => setProductForm({ ...productForm, cost: e.target.value })}
                      className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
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
                      className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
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
                      className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    />
                  </div>
                </div>

                <div className="pt-2 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowProductModal(false)}
                    className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-medium text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 text-sm"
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

  // ============================================================================
  // RENDER: CUSTOMERS DIRECTORY
  // ============================================================================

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
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Customers Directory
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Search by flavor preferences to re-engage repeat buyers via WhatsApp.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full xl:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                size={17}
              />
              <input
                type="text"
                placeholder="Search name, phone, or flavor..."
                value={customerSearchQuery}
                onChange={(e) => setCustomerSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
              />
            </div>

            {filteredCustomers.length > 0 && (
              <button
                onClick={handleCopyFilteredNumbers}
                className="inline-flex justify-center items-center gap-1.5 bg-emerald-600 text-white px-4 py-2.5 rounded-xl hover:bg-emerald-700 transition-colors shadow-sm whitespace-nowrap text-sm font-semibold"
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
              className="inline-flex justify-center items-center gap-1.5 bg-indigo-600 text-white px-4 py-2.5 rounded-xl hover:bg-indigo-700 transition-colors shadow-sm whitespace-nowrap text-sm font-semibold"
            >
              <Plus size={17} />
              <span>Add Customer</span>
            </button>
          </div>
        </div>

        {/* Quick Flavor Filter Chips */}
        {availableFlavorTags.length > 0 && (
          <div className="flex items-center flex-wrap gap-2">
            <span className="text-xs font-semibold text-slate-500 flex items-center space-x-1 mr-1">
              <Tag size={13} />
              <span>Quick Flavor Filter:</span>
            </span>
            <button
              onClick={() => setCustomerSearchQuery('')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                customerSearchQuery === ''
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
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
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {flavor}
              </button>
            ))}
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Customer Name
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Mobile Number
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Flavor Preferences
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Lifetime Value
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-slate-500 text-sm">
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
                        className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-4 px-6">
                          <div className="font-semibold text-slate-800">{customer.name}</div>
                          <div className="text-xs text-slate-400">
                            {customerSales.length} order{customerSales.length === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-4 px-6 text-slate-700 font-mono text-sm">
                          {customer.phone}
                        </td>
                        <td className="py-4 px-6 text-sm">
                          {cleanTags.length === 0 ? (
                            <span className="text-xs text-slate-400 italic">No tags yet</span>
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
                          {formatCurrency(ltv)}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <div className="flex justify-end items-center space-x-1">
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
                              className="text-rose-600 hover:bg-rose-50 p-2 rounded-lg"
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
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 border border-slate-200">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-900">
                  {customerForm.id ? 'Edit Customer' : 'Add New Customer'}
                </h3>
                <button
                  onClick={() => setShowCustomerModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleSaveCustomer} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customerForm.name}
                    onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })}
                    placeholder="Enter customer full name"
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerForm.phone}
                    onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                    placeholder="10-digit mobile number"
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Flavor Preferences / Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={customerForm.tags}
                    onChange={(e) => setCustomerForm({ ...customerForm, tags: e.target.value })}
                    placeholder="e.g. rose, mogra, wholesale"
                    className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  />
                </div>
                <div className="pt-2 flex space-x-3">
                  <button
                    type="button"
                    onClick={() => setShowCustomerModal(false)}
                    className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-medium text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 text-sm"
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

  // ============================================================================
  // RENDER: INVOICES LIST & THERMAL RECEIPT PREVIEW
  // ============================================================================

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
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Invoices & Sales History
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Search, audit, and reprint customer receipts.
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              size={17}
            />
            <input
              type="text"
              placeholder="Search Invoice ID, customer, phone, item..."
              value={invoiceSearchQuery}
              onChange={(e) => setInvoiceSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Customer
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Invoice ID
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Date & Time
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Items Sold
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Total Bill
                  </th>
                  <th className="py-3.5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredSales.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-slate-500 text-sm">
                      No invoices found.
                    </td>
                  </tr>
                ) : (
                  filteredSales.map((sale) => (
                    <tr
                      key={sale.id}
                      className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="font-semibold text-slate-800">
                          {sale.customer?.name || 'Walk-in Customer'}
                        </div>
                        {sale.customer?.phone && (
                          <div className="text-xs text-slate-500 font-mono">
                            {sale.customer.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6 font-mono text-sm font-semibold text-indigo-600">
                        {sale.id}
                      </td>
                      <td className="py-4 px-6 text-sm text-slate-600">
                        {new Date(sale.date).toLocaleString()}
                      </td>
                      <td className="py-4 px-6 text-sm text-slate-600">
                        {sale.items.reduce((sum, i) => sum + i.qty, 0)} units ({sale.items.length}{' '}
                        product{sale.items.length === 1 ? '' : 's'})
                      </td>
                      <td className="py-4 px-6 text-right font-bold text-slate-900">
                        {formatCurrency(sale.total)}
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

  const renderInvoice = () => {
    if (!currentInvoice) {
      return (
        <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 max-w-md mx-auto">
          <FileText size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-600 font-medium">No invoice selected.</p>
          <button
            onClick={() => setActiveTab('pos')}
            className="mt-4 px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold"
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
            className="inline-flex items-center space-x-2 text-sm font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-3.5 py-2 rounded-xl"
          >
            <ArrowLeft size={16} />
            <span>New Sale (POS)</span>
          </button>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveTab('invoices_list')}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-3.5 py-2 rounded-xl"
            >
              All Invoices
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-sm"
            >
              <Printer size={16} />
              <span>Print Receipt</span>
            </button>
          </div>
        </div>

        {/* Thermal Receipt Card */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 font-mono text-slate-800">
          <div className="text-center border-b-2 border-dashed border-slate-300 pb-5">
            <div className="w-14 h-14 bg-amber-500 rounded-2xl flex items-center justify-center text-white mx-auto mb-2.5 shadow">
              <span className="text-2xl font-serif italic font-bold">Om</span>
            </div>
            <h2 className="text-xl font-extrabold tracking-wide uppercase font-sans text-slate-900">
              OM AGARBATTI
            </h2>
            <p className="text-xs text-slate-500 font-sans mt-0.5">
              Pure Fragrances • Wholesale & Retail
            </p>
            <p className="text-xs text-slate-500 font-sans">TAX / RETAIL INVOICE</p>
          </div>

          <div className="py-4 border-b border-dashed border-slate-300 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice No:</span>
              <span className="font-bold">{currentInvoice.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date:</span>
              <span>{new Date(currentInvoice.date).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Customer:</span>
              <span className="font-semibold">
                {currentInvoice.customer?.name || 'Walk-in Customer'}
              </span>
            </div>
            {currentInvoice.customer?.phone && (
              <div className="flex justify-between">
                <span className="text-slate-500">Mobile:</span>
                <span>{currentInvoice.customer.phone}</span>
              </div>
            )}
          </div>

          <div className="py-4 border-b-2 border-dashed border-slate-300">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-left pb-2 font-semibold">Item</th>
                  <th className="text-center pb-2 font-semibold">Qty</th>
                  <th className="text-right pb-2 font-semibold">Rate</th>
                  <th className="text-right pb-2 font-semibold">Amt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {currentInvoice.items.map((item, index) => (
                  <tr key={`${item.id}-${index}`}>
                    <td className="py-2 pr-2 font-sans font-medium text-slate-800">{item.name}</td>
                    <td className="py-2 text-center">{item.qty}</td>
                    <td className="py-2 text-right">₹{item.price}</td>
                    <td className="py-2 text-right font-semibold">
                      {formatCurrency(item.price * item.qty)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="py-4 border-b border-dashed border-slate-300 flex justify-between items-center">
            <span className="text-sm font-bold uppercase">Grand Total</span>
            <span className="text-2xl font-extrabold text-slate-900">
              {formatCurrency(currentInvoice.total)}
            </span>
          </div>

          <div className="pt-5 text-center space-y-2">
            <div className="inline-flex flex-col items-center p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <QrCode size={88} className="text-slate-900" strokeWidth={1.5} />
              <span className="text-xs font-sans font-semibold text-slate-700 mt-1.5">
                Scan & Pay via UPI
              </span>
              <span className="text-xs text-slate-500">omagarbatti@upi</span>
            </div>
            <p className="text-xs font-sans text-slate-500 pt-2">
              Thank you for shopping with Om Agarbatti! Visit again.
            </p>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER: PREMIUM OWNER ANALYTICS DASHBOARD (Tier-2 Protected)
  // ============================================================================

  const renderDashboardProtected = () => {
    if (!isDashboardAuthenticated) {
      return (
        <div className="max-w-md mx-auto mt-8 sm:mt-16 bg-white rounded-3xl shadow-sm border border-stone-200/80 overflow-hidden">
          <div className="bg-[#f7f5f0] border-b border-stone-200/70 p-7 text-center text-stone-800">
            <div className="w-12 h-12 bg-white border border-stone-200 rounded-2xl flex items-center justify-center mx-auto mb-3 text-amber-700 shadow-2xs">
              <Lock size={20} strokeWidth={1.6} />
            </div>
            <h2 className="text-xl font-light tracking-wide text-stone-800">
              Owner Analytics Locked
            </h2>
            <p className="text-xs text-stone-500 font-light mt-1">
              Enter dashboard credentials to access revenue, profit &amp; inventory intelligence.
            </p>
          </div>

          <form onSubmit={handleDashboardLogin} className="p-7 space-y-4">
            {dashError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-sm flex items-center space-x-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{dashError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Dashboard Username
              </label>
              <input
                type="text"
                required
                value={dashUsername}
                onChange={(e) => setDashUsername(e.target.value)}
                placeholder="Enter username (om)"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Dashboard Password
              </label>
              <input
                type="password"
                required
                value={dashPassword}
                onChange={(e) => setDashPassword(e.target.value)}
                placeholder="Enter dashboard password"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors shadow-sm text-sm"
            >
              Unlock Owner Dashboard
            </button>
          </form>
        </div>
      );
    }

    const stockSplitData = [
      { name: 'Shop Stock', value: inventoryStats.totalShopStock, color: '#059669' },
      { name: 'Godown Stock', value: inventoryStats.totalGodownStock, color: '#d97706' }
    ].filter((d) => d.value > 0);

    const stockHealthData = [
      { name: 'In Stock', value: inventoryStats.inStockCount, color: '#10b981' },
      { name: 'Low Stock', value: inventoryStats.lowStockCount, color: '#f59e0b' },
      { name: 'Out of Stock', value: inventoryStats.outOfStockCount, color: '#e11d48' }
    ].filter((d) => d.value > 0);

    const lowAndOutProducts = inventory.filter((item) => getStockStatus(item).key !== 'in');

    // Filtered & Ranked Top-Selling Products
    const filteredTopProducts = analytics.allProductPerf
      .filter((p) => topProductsCategory === 'all' || (p.categoryId || '') === topProductsCategory)
      .sort((a, b) => (productChartMetric === 'qty' ? b.qty - a.qty : b.revenue - a.revenue));

    const totalMetricSum = filteredTopProducts.reduce(
      (sum, p) => sum + (productChartMetric === 'qty' ? p.qty : p.revenue),
      0
    );

    const displayedTopProducts =
      topProductsLimit === 'all'
        ? filteredTopProducts
        : filteredTopProducts.slice(0, Number(topProductsLimit));

    const TrendPill = ({ change }) => {
      if (change === null || change === undefined) return null;
      const isPositive = change >= 0;
      return (
        <span
          className={`inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
            isPositive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
          }`}
        >
          {isPositive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
          <span>
            {isPositive ? '+' : ''}
            {change}%
          </span>
        </span>
      );
    };

    return (
      <div className="space-y-6">
        {/* Dashboard Header & Global Date Range Controls */}
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
          <div>
            <h2 className="text-2xl font-normal text-stone-900 tracking-tight">
              Business Intelligence Dashboard
            </h2>
            <p className="text-sm text-stone-500 mt-0.5">
              Showing live performance for{' '}
              <span className="font-medium text-stone-700">{dateRange.label}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
            <div className="flex items-center gap-2 bg-white border border-stone-200 rounded-xl px-3 py-2 shadow-2xs">
              <Calendar size={15} className="text-amber-700 shrink-0" />
              <select
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value)}
                className="text-sm font-medium text-stone-700 bg-transparent outline-none"
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="last7">Last 7 Days</option>
                <option value="last30">Last 30 Days</option>
                <option value="thisMonth">This Month</option>
                <option value="lastMonth">Last Month</option>
                <option value="thisYear">This Year</option>
                <option value="all">All Time</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {datePreset === 'custom' && (
              <div className="flex items-center gap-2 bg-white border border-stone-200 rounded-xl px-3 py-1.5 text-xs">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="outline-none text-stone-700 font-medium"
                />
                <span className="text-stone-400">to</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="outline-none text-stone-700 font-medium"
                />
              </div>
            )}

            <button
              onClick={() => setIsDashboardAuthenticated(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs font-medium transition-colors"
            >
              <Unlock size={14} />
              <span>Lock</span>
            </button>
          </div>
        </div>

        {/* 11 Comprehensive Business KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-stone-500">
                Sales Revenue
              </span>
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <IndianRupee size={16} />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold text-stone-900">
                {formatCurrency(analytics.current.revenue)}
              </p>
              <TrendPill change={analytics.revenueChange} />
            </div>
            <p className="text-xs text-stone-400 mt-1">
              {analytics.current.orders} invoice{analytics.current.orders === 1 ? '' : 's'} in range
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-stone-500">
                Total Profit
              </span>
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <TrendingUp size={16} />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold text-emerald-700">
                {formatCurrency(analytics.current.profit)}
              </p>
              <TrendPill change={analytics.profitChange} />
            </div>
            <p className="text-xs text-stone-400 mt-1">
              Margin:{' '}
              {analytics.current.revenue > 0
                ? `${Math.round((analytics.current.profit / analytics.current.revenue) * 100)}%`
                : '0%'}
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-stone-500">
                Units Sold &amp; Orders
              </span>
              <div className="p-2 bg-amber-50 text-amber-700 rounded-xl">
                <ShoppingCart size={16} />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold text-stone-900">
                {analytics.current.units.toLocaleString()}{' '}
                <span className="text-sm font-normal text-stone-400">units</span>
              </p>
              <TrendPill change={analytics.unitsChange} />
            </div>
            <p className="text-xs text-stone-400 mt-1">
              Avg order:{' '}
              {analytics.current.orders > 0
                ? formatCurrency(Math.round(analytics.current.revenue / analytics.current.orders))
                : '₹0'}
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-stone-500">
                Customers &amp; Catalog
              </span>
              <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
                <Users size={16} />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline gap-3">
              <p className="text-2xl font-bold text-stone-900">{customers.length}</p>
              <span className="text-xs text-stone-400">buyers</span>
              <span className="text-stone-300">|</span>
              <p className="text-2xl font-bold text-stone-900">{inventoryStats.totalProducts}</p>
              <span className="text-xs text-stone-400">SKUs</span>
            </div>
            <p className="text-xs text-stone-400 mt-1">{categories.length} active categories</p>
          </div>
        </div>

        {/* Stock Visibility KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <Store size={14} className="text-emerald-600" />
              <span>Shop Stock</span>
            </div>
            <p className="text-xl font-bold text-emerald-700 mt-1.5">
              {inventoryStats.totalShopStock.toLocaleString()}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <Warehouse size={14} className="text-amber-600" />
              <span>Godown Stock</span>
            </div>
            <p className="text-xl font-bold text-amber-700 mt-1.5">
              {inventoryStats.totalGodownStock.toLocaleString()}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <Layers size={14} className="text-indigo-600" />
              <span>Total Available</span>
            </div>
            <p className="text-xl font-bold text-indigo-700 mt-1.5">
              {inventoryStats.totalAvailableStock.toLocaleString()}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <AlertTriangle size={14} className="text-amber-500" />
              <span>Low Stock SKUs</span>
            </div>
            <p className="text-xl font-bold text-amber-600 mt-1.5">
              {inventoryStats.lowStockCount}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500">
              <PackageX size={14} className="text-rose-500" />
              <span>Out of Stock</span>
            </div>
            <p className="text-xl font-bold text-rose-600 mt-1.5">
              {inventoryStats.outOfStockCount}
            </p>
          </div>
        </div>

        {/* Sales & Profit Trend Chart */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 shadow-2xs">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                Sales Revenue &amp; Profit Trend
              </h3>
              <p className="text-xs text-stone-500">
                Calculated from actual invoice transactions in the selected date range
              </p>
            </div>
            <div className="inline-flex bg-stone-100 p-1 rounded-xl text-xs font-medium">
              {['daily', 'weekly', 'monthly'].map((g) => (
                <button
                  key={g}
                  onClick={() => setChartGranularity(g)}
                  className={`px-3 py-1.5 rounded-lg capitalize transition-colors ${
                    chartGranularity === g
                      ? 'bg-white text-stone-900 shadow-2xs font-semibold'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {analytics.trendSeries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-stone-400 text-sm bg-stone-50/70 rounded-xl border border-dashed border-stone-200">
              <BarChart3 size={32} className="mb-2 opacity-40" />
              <p>No sales recorded in {dateRange.label}.</p>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.trendSeries}
                  margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="profFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#78716c' }} />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#78716c' }}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      formatCurrency(value),
                      name === 'revenue' ? 'Revenue' : 'Profit'
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e7e5e4',
                      fontSize: '12px'
                    }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fill="url(#revFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    name="Profit"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fill="url(#profFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top-Selling Products Section (Quantity-Wise & Revenue-Wise) */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 shadow-2xs space-y-5">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-amber-50 text-amber-700 rounded-xl">
                <Award size={19} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-stone-900">
                  Top-Selling Products ({productChartMetric === 'qty' ? 'By Quantity Sold' : 'By Revenue'})
                </h3>
                <p className="text-xs text-stone-500">
                  Ranked directly from invoice items • Highest seller highlighted
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex bg-stone-100 p-1 rounded-xl text-xs font-medium">
                <button
                  onClick={() => setProductChartMetric('qty')}
                  className={`px-3 py-1 rounded-lg ${
                    productChartMetric === 'qty'
                      ? 'bg-white text-stone-900 shadow-2xs font-semibold'
                      : 'text-stone-500'
                  }`}
                >
                  Units Sold
                </button>
                <button
                  onClick={() => setProductChartMetric('revenue')}
                  className={`px-3 py-1 rounded-lg ${
                    productChartMetric === 'revenue'
                      ? 'bg-white text-stone-900 shadow-2xs font-semibold'
                      : 'text-stone-500'
                  }`}
                >
                  Revenue
                </button>
              </div>

              <select
                value={topProductsCategory}
                onChange={(e) => setTopProductsCategory(e.target.value)}
                className="px-3 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-700 outline-none"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                value={topProductsLimit}
                onChange={(e) => setTopProductsLimit(e.target.value)}
                className="px-3 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-700 outline-none"
              >
                <option value="5">Top 5</option>
                <option value="10">Top 10</option>
                <option value="all">All Products</option>
              </select>
            </div>
          </div>

          {displayedTopProducts.length === 0 ? (
            <div className="py-12 text-center text-stone-400 text-sm bg-stone-50/70 rounded-xl border border-dashed border-stone-200">
              No product sales found for the selected filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Horizontal Bar Chart */}
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={displayedTopProducts}
                    layout="vertical"
                    margin={{ top: 5, right: 24, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#78716c' }}
                      tickFormatter={(v) => (productChartMetric === 'revenue' ? `₹${v}` : v)}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      tick={{ fontSize: 11, fill: '#44403c' }}
                      tickFormatter={(v) => (v.length > 22 ? `${v.slice(0, 22)}…` : v)}
                    />
                    <Tooltip
                      formatter={(val) =>
                        productChartMetric === 'qty'
                          ? [`${val} units`, 'Quantity Sold']
                          : [formatCurrency(val), 'Sales Revenue']
                      }
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e7e5e4',
                        fontSize: '12px'
                      }}
                    />
                    <Bar
                      dataKey={productChartMetric}
                      radius={[0, 8, 8, 0]}
                      barSize={22}
                    >
                      {displayedTopProducts.map((entry, idx) => (
                        <Cell
                          key={entry.id}
                          fill={idx === 0 ? '#d97706' : '#4f46e5'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Ranked Product Leaderboard */}
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {displayedTopProducts.map((prod, idx) => {
                  const metricVal = productChartMetric === 'qty' ? prod.qty : prod.revenue;
                  const sharePct =
                    totalMetricSum > 0 ? Math.round((metricVal / totalMetricSum) * 100) : 0;

                  return (
                    <div
                      key={prod.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        idx === 0
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-stone-50/60 border-stone-200/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                            idx === 0
                              ? 'bg-amber-500 text-white'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-800 truncate">
                            {prod.name}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-stone-500">
                            <span>{sharePct}% share</span>
                            <span>•</span>
                            <span>
                              Stock: S:{prod.shopStock} / G:{prod.godownStock}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-stone-900">{prod.qty} units</p>
                        <p className="text-xs font-semibold text-emerald-700">
                          {formatCurrency(prod.revenue)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Category Performance & Inventory Distribution Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Category Revenue & Units Chart */}
          <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 shadow-2xs">
            <h3 className="text-base font-semibold text-stone-900">Category Performance</h3>
            <p className="text-xs text-stone-500 mb-4">
              Category-wise revenue, units sold, and stock distribution
            </p>
            {analytics.categoryPerformance.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-sm text-stone-400">
                No category data available.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.categoryPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#57534e' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#78716c' }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e7e5e4',
                        fontSize: '12px'
                      }}
                    />
                    <Legend />
                    <Bar dataKey="revenue" name="Revenue (₹)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="stockQty" name="Total Stock" fill="#d97706" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Inventory Split & Stock Health Donuts */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 shadow-2xs space-y-5">
            <div>
              <h3 className="text-base font-semibold text-stone-900">Shop vs Godown Stock</h3>
              <div className="h-40 w-full mt-2">
                {stockSplitData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-stone-400">
                    No stock available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stockSplitData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={38}
                        outerRadius={58}
                        paddingAngle={3}
                      >
                        {stockSplitData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend iconSize={10} wrapperStyle={{ fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-stone-100">
              <h4 className="text-sm font-semibold text-stone-800 mb-2">Stock Health Breakdown</h4>
              <div className="space-y-2 text-xs">
                {stockHealthData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-stone-600">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: d.color }}
                      />
                      {d.name}
                    </span>
                    <span className="font-bold text-stone-800">{d.value} SKUs</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Low Stock & Out-of-Stock Action Alert Table */}
        {lowAndOutProducts.length > 0 && (
          <div className="bg-white rounded-2xl border border-amber-200/80 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 bg-amber-50/60 border-b border-amber-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle size={17} className="text-amber-600" />
                <h3 className="text-sm font-bold text-stone-900">
                  Stock Attention Needed ({lowAndOutProducts.length} products)
                </h3>
              </div>
              <button
                onClick={() => setActiveTab('inventory')}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Manage Inventory →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-100 text-xs text-stone-500 uppercase">
                    <th className="py-3 px-6">Product</th>
                    <th className="py-3 px-4 text-center">Godown</th>
                    <th className="py-3 px-4 text-center">Shop</th>
                    <th className="py-3 px-4 text-center">Total</th>
                    <th className="py-3 px-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lowAndOutProducts.map((item) => (
                    <tr key={item.id} className="border-b border-stone-100 last:border-0">
                      <td className="py-3 px-6 font-medium text-stone-800">{item.name}</td>
                      <td className="py-3 px-4 text-center font-semibold text-amber-700">
                        {item.godownStock}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-rose-600">
                        {item.shopStock}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-stone-800">
                        {getTotalStock(item)}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <StockStatusBadge item={item} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Recent Sales Log in Selected Date Range */}
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
            <h3 className="text-base font-semibold text-stone-900">
              Recent Sales &amp; Profit Log
            </h3>
            <span className="text-xs text-stone-500">
              {analytics.currentSales.length} invoice{analytics.currentSales.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200">
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Customer
                  </th>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Invoice ID
                  </th>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Date
                  </th>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-stone-500 text-right">
                    Total
                  </th>
                  <th className="py-3 px-6 text-xs font-semibold uppercase tracking-wider text-stone-500 text-right">
                    Profit
                  </th>
                </tr>
              </thead>
              <tbody>
                {analytics.currentSales.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-8 text-center text-stone-400 text-sm">
                      No sales recorded for this date range.
                    </td>
                  </tr>
                ) : (
                  analytics.currentSales.slice(0, 10).map((sale) => (
                    <tr
                      key={sale.id}
                      className="border-b border-stone-100 hover:bg-stone-50/70 transition-colors"
                    >
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-stone-800">
                          {sale.customer?.name || 'Walk-in Customer'}
                        </div>
                        {sale.customer?.phone && (
                          <div className="text-xs text-stone-400 font-mono">
                            {sale.customer.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-6 font-mono text-xs text-indigo-600 font-semibold">
                        {sale.id}
                      </td>
                      <td className="py-3.5 px-6 text-xs text-stone-500">
                        {new Date(sale.date).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-6 text-right font-semibold text-stone-900">
                        {formatCurrency(sale.total)}
                      </td>
                      <td className="py-3.5 px-6 text-right font-semibold text-emerald-700">
                        +{formatCurrency(sale.profit || 0)}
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

  // ============================================================================
  // MAIN WORKSPACE SHELL
  // ============================================================================

  const headerTitles = {
    pos: 'Point of Sale (POS)',
    inventory: 'Inventory & Stock Control',
    customers: 'Customers Directory',
    invoices_list: 'Invoices & Sales History',
    invoice: 'Invoice Preview',
    dashboard: 'Owner Analytics Dashboard'
  };

  return (
    <div className="flex h-screen bg-[#faf9f7] font-sans font-light text-stone-800 overflow-hidden relative">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-stone-900/25 backdrop-blur-xs z-30 lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Minimal Light Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-72 bg-white border-r border-stone-200/80 text-stone-600 flex flex-col shrink-0 transition-transform duration-200 ease-in-out print:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-6 flex items-center justify-between border-b border-stone-100">
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 bg-amber-50 border border-amber-200/80 rounded-xl flex items-center justify-center text-amber-800 shrink-0">
              <span className="text-xl font-serif italic font-normal">Om</span>
            </div>
            <div>
              <span className="text-base font-medium text-stone-800 tracking-wide block leading-tight">
                OM Agarbatti
              </span>
              <span className="text-[10px] text-stone-400 font-normal uppercase tracking-[0.2em]">
                Enterprise CRM
              </span>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-stone-400 hover:text-stone-700 rounded-lg"
            aria-label="Close menu"
          >
            <X size={20} strokeWidth={1.6} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-1">
          {[
            { id: 'pos', icon: ScanLine, label: 'Point of Sale (POS)' },
            { id: 'inventory', icon: Package, label: 'Inventory & Stock' },
            { id: 'customers', icon: Users, label: 'Customers' },
            { id: 'invoices_list', icon: FileText, label: 'Invoices' },
            { id: 'dashboard', icon: LayoutDashboard, label: 'Analytics Dashboard' }
          ].map((item) => {
            const IconComponent = item.icon;
            const isActive =
              activeTab === item.id || (activeTab === 'invoice' && item.id === 'invoices_list');

            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center space-x-3.5 px-4 py-3 rounded-xl transition-all duration-150 ${
                  isActive
                    ? 'bg-stone-100 text-stone-900 font-medium'
                    : 'text-stone-500 hover:bg-stone-50 hover:text-stone-800 font-normal'
                }`}
              >
                <IconComponent
                  size={19}
                  strokeWidth={1.6}
                  className={isActive ? 'text-amber-700' : 'text-stone-400'}
                />
                <span className="text-sm tracking-wide">{item.label}</span>
                {item.id === 'dashboard' && !isDashboardAuthenticated && (
                  <Lock size={13} strokeWidth={1.6} className="ml-auto text-stone-400" />
                )}
                {item.id === 'inventory' &&
                  inventoryStats.lowStockCount + inventoryStats.outOfStockCount > 0 && (
                    <span className="ml-auto text-[11px] font-medium bg-amber-50 border border-amber-200/80 text-amber-700 px-2 py-0.5 rounded-full">
                      {inventoryStats.lowStockCount + inventoryStats.outOfStockCount}
                    </span>
                  )}
              </button>
            );
          })}
        </nav>

        {/* Quick Live Stock Pill in Sidebar */}
        <div className="mx-4 mb-4 p-3.5 rounded-xl bg-[#faf9f7] border border-stone-200/70 text-xs space-y-1.5">
          <div className="flex justify-between text-stone-500">
            <span>Shop Stock</span>
            <span className="font-medium text-emerald-700">{inventoryStats.totalShopStock}</span>
          </div>
          <div className="flex justify-between text-stone-500">
            <span>Godown Stock</span>
            <span className="font-medium text-amber-700">{inventoryStats.totalGodownStock}</span>
          </div>
          <div className="flex justify-between text-stone-700 pt-1.5 border-t border-stone-200/70">
            <span className="font-normal">Total Stock</span>
            <span className="font-medium text-stone-900">{inventoryStats.totalAvailableStock}</span>
          </div>
        </div>

        {/* User Profile & Logout */}
        <div className="p-4 border-t border-stone-100">
          <div className="flex items-center justify-between bg-[#faf9f7] border border-stone-200/70 p-3 rounded-xl">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 bg-stone-200/80 text-stone-700 rounded-xl flex items-center justify-center font-medium text-sm">
                O
              </div>
              <div className="text-left text-sm">
                <p className="text-stone-800 font-medium leading-tight">Om Admin</p>
                <p className="text-stone-400 text-xs font-light">Shop Owner</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 rounded-lg transition-colors"
              title="Logout"
            >
              <LogOut size={17} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/90 backdrop-blur-xs border-b border-stone-200/80 flex items-center justify-between px-4 sm:px-8 shrink-0 print:hidden">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-stone-500 hover:bg-stone-100 rounded-lg"
              aria-label="Open menu"
            >
              <Menu size={21} strokeWidth={1.6} />
            </button>
            <h1 className="text-lg font-normal text-stone-800 tracking-wide">
              {headerTitles[activeTab] || 'OM Agarbatti CRM'}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 text-xs font-normal text-stone-500 bg-stone-100/80 px-3 py-1.5 rounded-full">
              <span>Stock:</span>
              <strong className="font-medium text-emerald-700">S:{inventoryStats.totalShopStock}</strong>
              <span className="text-stone-300">|</span>
              <strong className="font-medium text-amber-700">G:{inventoryStats.totalGodownStock}</strong>
            </div>
            {(() => {
              const s = {
                idle: ['Live', 'emerald'],
                loading: ['Loading data…', 'amber'],
                saving: ['Saving…', 'amber'],
                synced: ['Saved to cloud', 'emerald'],
                offline: ['Offline – not saved yet', 'rose'],
                error: ['Cloud error – retrying', 'rose']
              }[cloudStatus] || ['Live', 'emerald'];
              const tone = {
                emerald: 'text-emerald-700 bg-emerald-50/80 border-emerald-200/70',
                amber: 'text-amber-700 bg-amber-50/80 border-amber-200/70',
                rose: 'text-rose-700 bg-rose-50/80 border-rose-200/70'
              }[s[1]];
              const dot = { emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500' }[s[1]];
              return (
                <div
                  className={`text-xs font-normal border px-3 py-1.5 rounded-full flex items-center space-x-1.5 ${tone}`}
                  title="Your stock, customers and sales are saved to the cloud database"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
                  <span>{s[0]}</span>
                </div>
              );
            })()}
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">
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
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900 mb-2">Confirm Delete</h3>
            <p className="text-sm text-slate-600 mb-5">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-slate-900">&quot;{deleteConfirm.name}&quot;</span>?
              {deleteConfirm.type === 'category'
                ? ' Products in this category will become Uncategorized.'
                : ' This action cannot be undone.'}
            </p>
            <div className="flex space-x-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteAction}
                className="flex-1 px-4 py-2.5 bg-rose-600 text-white rounded-xl hover:bg-rose-700 text-sm font-semibold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Old data found on this device */}
      {legacyOffer && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold text-slate-900">Data found only on this device</h2>
            <p className="mt-2 text-sm text-slate-600">
              An older version of the app saved this on this browser. It is <b>not</b> in your database.
              Choose what to do. Either way it is removed from this device afterwards.
            </p>
            <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
              {legacyOffer.products.length > 0 && (
                <li>
                  • <b>{legacyOffer.products.length}</b> product(s) not in the database:{' '}
                  <span className="text-slate-500">
                    {legacyOffer.products.slice(0, 4).map((x) => x.name).join(', ')}
                    {legacyOffer.products.length > 4 ? '…' : ''}
                  </span>
                </li>
              )}
              {legacyOffer.changedProducts.length > 0 && (
                <li>
                  • <b>{legacyOffer.changedProducts.length}</b> product(s) with different stock/price numbers than the database
                </li>
              )}
              {legacyOffer.customers.length > 0 && (
                <li>
                  • <b>{legacyOffer.customers.length}</b> customer(s):{' '}
                  <span className="text-slate-500">
                    {legacyOffer.customers.slice(0, 4).map((x) => x.name).join(', ')}
                    {legacyOffer.customers.length > 4 ? '…' : ''}
                  </span>
                </li>
              )}
              {legacyOffer.sales.length > 0 && (
                <li>
                  • <b>{legacyOffer.sales.length}</b> invoice(s):{' '}
                  <span className="text-slate-500">
                    {legacyOffer.sales
                      .slice(0, 4)
                      .map((x) => `${x.id} (₹${x.total})`)
                      .join(', ')}
                    {legacyOffer.sales.length > 4 ? '…' : ''}
                  </span>
                </li>
              )}
              {legacyOffer.stock.length > 0 && (
                <li>
                  • <b>{legacyOffer.stock.length}</b> stock-history entr{legacyOffer.stock.length === 1 ? 'y' : 'ies'}
                </li>
              )}
              {legacyOffer.categories.length > 0 && (
                <li>
                  • <b>{legacyOffer.categories.length}</b> categor{legacyOffer.categories.length === 1 ? 'y' : 'ies'}
                </li>
              )}
            </ul>
            <div className="mt-6 flex flex-col space-y-2">
              <button
                onClick={() => finishLegacy('all')}
                className="w-full bg-slate-900 text-white text-sm font-medium py-3 rounded-xl hover:bg-slate-800 transition-colors"
              >
                Add to database (use this device's numbers)
              </button>
              <button
                onClick={() => finishLegacy('new')}
                className="w-full text-sm font-medium py-3 rounded-xl border border-slate-200 text-slate-800 hover:bg-slate-50 transition-colors"
              >
                Add only what is missing (keep database numbers)
              </button>
              <button
                onClick={() => finishLegacy('discard')}
                className="w-full text-sm font-medium py-3 rounded-xl text-rose-600 hover:bg-rose-50 transition-colors"
              >
                Discard this old data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl flex items-center space-x-2.5 text-sm font-medium print:hidden border border-slate-700">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}