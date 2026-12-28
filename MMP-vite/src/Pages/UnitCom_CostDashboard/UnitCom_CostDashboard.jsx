import React, { useState, useEffect,useMemo , useRef } from 'react';
import Chart from 'chart.js/auto';
import { getUnitcompoenentDetailFilter, getUnitcompoenentDetailFilterMMP, getUnitcompoenentDetailFilterMMPDashboard, fetchUnitComponentReportSeprateProductMMPDashboard, fetchProductWiseAverageValueMMPUnitconsumptionDashboard } from '../../Services/Services_09';
import { downloadPTLCostValidation, getProductAndPartcode } from '../../Services/Services';
import './UnitCom_CostDashboard.css';
import LoadingOverlay from "../../components/Com_Component/LoadingOverlay";
import {
  Box, LayoutGrid, FileText, Truck, Database, Wrench, ChartColumn,
  CalendarDays, ChevronDown, Search, RotateCcw, Users, Download, LoaderCircle, ChartPie
} from 'lucide-react';
import MultiSelectDropdown from './MultiSelectDropdown';
import nokiaLogo from '../../assets/Nokia-Logo.png';

// normalise "" / "x" / ["x","y"] → string[]
const toList = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);

// Builds the dashboard filter payload.
// Products / groups are sent ONLY as lists — one selection = 1-item list,
// several selections = multi-item list, none = [].
// Month filter is sent ONLY as fromMonthYear / toMonthYear (no separate monthYear):
//  - fromMonthYear only when a From value exists ("yyyy-MM", or "yyyy" for the default current-year load)
//  - toMonthYear only when BOTH From and To exist (never To on its own)
const buildFilterPayload = (productnames, fromMonthYear, productgroups, toMonthYear) => ({
  productnames:  toList(productnames),
  productgroups: toList(productgroups),
  search:        null,
  ...(fromMonthYear ? { fromMonthYear } : {}),
  ...(fromMonthYear && toMonthYear ? { toMonthYear } : {})
});

const MSG_FROM_FIRST = "Please select From Month/Year first.";

// Initial page load: From Year defaults to this year-only value (payload: { fromMonthYear: "2026" }).
const DEFAULT_FROM_YEAR = "2026";

// Product-wise Total Value report (fetchUnitComponentReportSeprateProductMMPDashboard).
// Disabled for now — set to true to call the API and show the report card again.
const ENABLE_PRODUCT_TOTALS_REPORT = false;

// ── Monthly chart view controls ──
// dataset index: 0 = Total Cost, 1 = Average Cost, 2 = Repaired Qty
const CHART_MODES = [
  { value: "ALL",     label: "SELECT ALL"   },
  { value: "TOT_AVG", label: "TOT vs AVG"   },
  { value: "TOTAL",   label: "TOTAL COST"   },
  { value: "AVG",     label: "AVERAGE COST" },
];
const isTotalVisible = mode => mode === "ALL" || mode === "TOT_AVG" || mode === "TOTAL";
const isAvgVisible   = mode => mode === "ALL" || mode === "TOT_AVG" || mode === "AVG";
// bar colours (Nokia palette) — shared by the chart datasets and the HTML legend above the chart
const BAR_COLORS = { total: "#0B44C8", avg: "#8DB8F0", qty: "#7C3AED" };
// vertical bar gradients (top → bottom) — visual only
const BAR_GRADIENTS = {
  total: ["#2F6BEA", "#0B36A8"],
  avg:   ["#C3DBF8", "#8DB8F0"],
  qty:   ["#B79AF5", "#7C3AED"],
};
const BAR_HOVER = { total: "#0A3AB0", avg: "#7FAEEB", qty: "#6D28D9" };
// value-label text colours; average labels sit on a lime pill
const BAR_LABEL = { total: "#0B44C8", avg: "#26330A", qty: "#6D28D9" };
const AVG_LABEL_BG = "#D4EC7E";

// draws a bar value label (textBaseline "bottom" at y); optional rounded pill behind it
const drawValueLabel = (ctx, text, x, y, color, bg) => {
  if (bg) {
    const size = parseInt((ctx.font.match(/(\d+)px/) || [])[1], 10) || 12;
    const w = ctx.measureText(text).width + 10;
    const h = size + 6;
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h, w, h, h / 2);
    else ctx.rect(x - w / 2, y - h, w, h);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(text, x, y - 3);
    return;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
};
// returns a scriptable backgroundColor that paints a vertical gradient over the chart area
const barGradient = ([top, bottom]) => {
  let cache = null, cacheKey = "";
  return (c) => {
    const { ctx, chartArea } = c.chart;
    if (!chartArea) return bottom;                     // first layout pass
    const key = `${chartArea.top}|${chartArea.bottom}`;
    if (!cache || key !== cacheKey) {
      cache = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
      cache.addColorStop(0, bottom);
      cache.addColorStop(1, top);
      cacheKey = key;
    }
    return cache;
  };
};
// chart title per dropdown option (ALL / TOT_AVG / TOTAL keep the default title)
// const chartTitleFor  = mode => (mode === "AVG" ? "Monthly Average Cost" : "Monthly Total Cost");
const chartTitleFor = mode => mode === "AVG" ? "Monthwise Average Cost" : mode === "TOT_AVG"
      ? "Monthwise Total vs Average"  : "Monthwise Cost Consumption";
// how many months fit in the chart viewport before horizontal scrolling kicks in
const BAR_AXIS_PAD = 120;   // room for the left (€) + right (qty) axes
const visibleMonthsFor = (w) => (w >= 1000 ? 8 : w >= 760 ? 6 : w >= 520 ? 4 : 3);

// ── Product-wise Cost & Repair Analysis chart (separate from the monthly chart) ──
const prodChartTitleFor = mode => mode === "TOT_AVG" ? "Product-wise Total vs Average Analysis"
      : mode === "TOTAL" ? "Product-wise Total Cost Analysis"
      : mode === "AVG"   ? "Product-wise Average Cost Analysis"
      : "Product-wise Cost & Repair Analysis";
const AVG_AXIS_PAD = 120;                      // room for the left (€) + right (qty) axes
const productsVisibleFor = (w) => (w >= 1000 ? 12 : w >= 760 ? 8 : w >= 520 ? 6 : 4);  // max 12 per view
// display only: cost shown with exactly two decimals (e.g. €152,929.21)
const fmtAvgValue = (v) => {
  const n = Number(v) || 0;
  return "€" + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const shortProductName = (s, max = 14) => (s.length > max ? s.slice(0, max - 1) + "…" : s);

const MONTH_MAP = {
  "01":"P01 Jan","02":"P02 Feb","03":"P03 Mar","04":"P04 Apr",
  "05":"P05 May","06":"P06 Jun","07":"P07 Jul","08":"P08 Aug",
  "09":"P09 Sep","10":"P10 Oct","11":"P11 Nov","12":"P12 Dec"
};

// Nokia palette — colour stays bound to its category (index order of the data, before sorting)
const DONUT_COLORS = ["#0B36A8","#8DB8F0","#2F6BEA","#B5D334","#7C3AED","#0A86A6"];
//                    DTL        PTL        Total      Avg
const PIE_COLORS   = ["#8DB8F0","#0B36A8","#2F6BEA","#B5D334"];
const PIE_LABELS   = ["DTL cost","PTL cost","Total cost","Avg cost/unit"];
// Consumption Contribution: categories always shown (ids = normalised API keys accepted for each)
const REQUESTER_CATEGORIES = [
  { ids: ["submodule"],              label: "Sub Module"  },
  { ids: ["others", "other"],        label: "Others"      },
  { ids: ["thermalgel", "thermal"],  label: "Thermal Gel" },
  { ids: ["ptl"],                    label: "PTL"         },
];

// KPI card water wave: two identical periods (0–1200, 1200–2400) so translateX(-50%) loops seamlessly
const LIQUID_WAVE_PATH =
  "M0,40 C200,10 400,10 600,40 C800,70 1000,70 1200,40 " +
  "C1400,10 1600,10 1800,40 C2000,70 2200,70 2400,40 L2400,100 L0,100 Z";

// Funnel visual for the Cost / Requester breakdown cards (UI only — renders values it is given).
// Segments narrow from 100% to ~44% of the funnel width; each one tapers into the next.
const Funnel = ({ items }) => {
  const n = items.length || 1;
  const step = 56 / n;
  return (
    <div className="ucd-funnel">
      {items.map((it, i) => {
        const w = 100 - i * step;                  // top width of this segment (% of funnel)
        const inset = ((step / 2) / w) * 100;      // bottom inset per side (% of this segment)
        return (
          <div
            key={it.key}
            className="ucd-funnel-seg"
            title={it.title}
            style={{
              width: `${w}%`,
              "--seg": it.color,
              clipPath: `polygon(0 0, 100% 0, ${100 - inset}% 100%, ${inset}% 100%)`,
            }}
          >
            <span>{it.text}</span>
          </div>
        );
      })}
    </div>
  );
};

// const METRICS_CFG = [
//   { key:"dtl", cls:"m1", label:"Total DTL Cost",  hint:"Direct Line issuance" },
//   { key:"ptl", cls:"m2",  label:"Total PTL Cost",  hint:"Parts Moving PTL"  },
//   { key:"tot", cls:"m3",  label:"Total Cost",      hint:"DTL + PTL combined"      },
//   { key:"avg", cls:"m4",  label:"Avg Cost / Unit", hint:"Per Repaired unit"       },
// ];

const METRICS_CFG = [
  { key:"other", cls:"m5", label:"OGI & Thermal Gel Cost", hint:"Requester: Others",    icon:<Box size={20} strokeWidth={2} /> },
  { key:"sub",   cls:"m6", label:"Sub Module Cost",   hint:"Requester: Submodule", icon:<LayoutGrid size={20} strokeWidth={2} /> },
  { key:"dtl",   cls:"m1", label:"Total DTL Cost",    hint:"Direct line issuance", icon:<FileText size={20} strokeWidth={2} /> },
  { key:"ptl",   cls:"m2", label:"Total PTL Cost",    hint:"Parts moving PTL",     icon:<Truck size={20} strokeWidth={2} /> },
  { key:"tot",   cls:"m3", label:"Total Cost",        hint:"DTL + PTL combined",   icon:<Database size={20} strokeWidth={2} /> },
  { key:"qty",   cls:"m7", label:"Repaired Qty",      hint:"Total repaired units", icon:<Wrench size={20} strokeWidth={2} /> },
  { key:"avg",   cls:"m4", label:"Avg Cost / Unit",   hint:"Per repaired unit",    icon:<ChartColumn size={20} strokeWidth={2} /> },
];

function fmtFull(v) {
  return "€" + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// "2026-09" → "P09'26" — the year suffix comes from each record's own monthYear
function periodLabel(my) {
  const [yyyy, mm] = String(my ?? "").split("-");
  const base = MONTH_MAP[mm];
  if (!base) return my;
  return /^\d{4}$/.test(yyyy) ? `${base}'${yyyy.slice(-2)}` : base;
}

// X-axis tick only: "2026-09" → "P09'2026" (period number + the record's own four-digit year)
function periodAxisLabel(my) {
  const [yyyy, mm] = String(my ?? "").split("-");
  if (!/^\d{2}$/.test(mm ?? "") || !/^\d{4}$/.test(yyyy)) return periodLabel(my);
  return `P${mm}'${yyyy}`;
}

// function computeAvgOfAverages(rows) {
//   if (!rows || rows.length === 0) return 0;

//   // Only count months that actually have repaired qty — a month with
//   // totalrepairedQty = 0 (or missing) shouldn't drag the average down
//   // just because its averageCostPerUnit defaulted to 0.
//   const validRows = rows.filter(r => Number(r.totalrepairedQty) > 0);
//   if (validRows.length === 0) return 0;

//   const sum = validRows.reduce((s, r) => s + (Number(r.averageCostPerUnit) || 0), 0);
//   return sum / validRows.length;
// }

function computeAverageCost(rows) {
  if (!rows || rows.length === 0) return 0;

  const totalCost = rows.reduce(
    (sum, r) => sum + (Number(r.totalCost) || 0),
    0
  );

  const totalRepairedQty = rows.reduce(
    (sum, r) => sum + (Number(r.totalrepairedQty) || 0),
    0
  );

  return totalRepairedQty > 0
    ? totalCost / totalRepairedQty
    : 0;
}

const UnitCom_CostDashboard = () => {
  const [dashboardData,   setDashboardData]   = useState([]);
  const [productDetail,   setProductDetail]   = useState([]);
  const [loading,         setLoading]         = useState(false);
  const [drillLoading,    setDrillLoading]    = useState(false);
  const [selectedProducts, setSelectedProducts] = useState([]);   // multi-select
  const [fromMonth,       setFromMonth]       = useState("");   // "yyyy-MM"
  const [toMonth,         setToMonth]         = useState("");   // "yyyy-MM"
  const [monthError,      setMonthError]      = useState("");
  const [drillMonth,      setDrillMonth]      = useState(null);
  const [pieLegendData,   setPieLegendData]   = useState(null);
  const [donutLegendData, setDonutLegendData] = useState({});
  const [drillData,       setDrillData]       = useState(null);

  // Monthly chart: series visibility + responsive scroll width
  const [chartMode,     setChartMode]     = useState("ALL");   // Select All by default
  const [showQty,       setShowQty]       = useState(true);
  const [barViewportW,  setBarViewportW]  = useState(0);
  const chartModeRef = useRef("ALL");
  const showQtyRef   = useRef(true);
  const barScrollRef = useRef(null);

  const barRef         = useRef(null);
  // fixed (non-scrolling) copies of the left € axis and right Qty axis
  const axisLeftRef    = useRef(null);
  const axisRightRef   = useRef(null);
  const donutRef       = useRef(null);
  const pieRef         = useRef(null);
  const barChartInst   = useRef(null);
  const donutChartInst = useRef(null);
  const pieChartInst   = useRef(null);
  const dashboardDataRef   = useRef([]);
  const selectedProductRef = useRef([]);
  const [currentFilter, setCurrentFilter] = useState(buildFilterPayload([], "", []));

const [selectedProductGroups, setSelectedProductGroups] = useState([]);   // multi-select
function fmtQty(v) {
  return Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
}
  useEffect(() => { dashboardDataRef.current = dashboardData; }, [dashboardData]);
  useEffect(() => { selectedProductRef.current = selectedProducts; }, [selectedProducts]);

//   useEffect(() => {
//   const handleClickOutside = (event) => {
//     if (
//       productDropdownRef.current &&
//       !productDropdownRef.current.contains(event.target)
//     ) {
//       setProductDropdownOpen(false);
//     }
//   };

//   document.addEventListener("mousedown", handleClickOutside);

//   return () => {
//     document.removeEventListener("mousedown", handleClickOutside);
//   };
// }, []);

// (click-outside handling now lives inside MultiSelectDropdown)

useEffect(() => {
  fetchPartAndProduct();
  // initial load: From Year = 2026, payload carries only fromMonthYear: "2026".
  // Product-wise average API is NOT called here — only when the user applies / changes filters.
  fetchDashboard([], DEFAULT_FROM_YEAR, [], undefined, { skipProductAverages: true });
  setCurrentFilter(buildFilterPayload([], DEFAULT_FROM_YEAR, []));
}, []);

  useEffect(() => {
    if (dashboardData.length > 0) {
      buildBarChart();
      aggregateAndSetState(dashboardData);
    } else {
      if (barChartInst.current) { barChartInst.current.destroy(); barChartInst.current = null; }
      aggregateAndSetState([]);
    }
    return () => {
      if (barChartInst.current) { barChartInst.current.destroy(); barChartInst.current = null; }
    };
  }, [dashboardData]);

  // Apply chart view selection to the live chart (no rebuild, no refetch)
  useEffect(() => {
    chartModeRef.current = chartMode;
    showQtyRef.current   = showQty;
    const ch = barChartInst.current;
    if (!ch) return;
    ch.setDatasetVisibility(0, isTotalVisible(chartMode));
    ch.setDatasetVisibility(1, isAvgVisible(chartMode));
    ch.setDatasetVisibility(2, showQty);
    ch.update();
  }, [chartMode, showQty]);

  // Track the chart viewport width → decides months-per-view and scroll width
  useEffect(() => {
    const el = barScrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(entries => {
      setBarViewportW(Math.floor(entries[0].contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, dashboardData.length]);   // scroll box is re-mounted after loading / empty states

  useEffect(() => {
    if (pieChartInst.current) { pieChartInst.current.destroy(); pieChartInst.current = null; }
    if (pieLegendData && pieRef.current) {
      buildPieChart(pieLegendData);
    }
  }, [pieLegendData]);

  useEffect(() => {
    if (donutChartInst.current) { donutChartInst.current.destroy(); donutChartInst.current = null; }
    if (Object.keys(donutLegendData).length > 0 && donutRef.current) {
      buildDonutChart(donutLegendData);
    }
  }, [donutLegendData]);

const fetchPartAndProduct = () => {
  getProductAndPartcode()
    .then(res => setProductDetail(res.data?.ProductDetail || []))
    .catch(err => console.error("Error:", err));
};

// ⬇️ these must live at the top level of the component, NOT inside fetchPartAndProduct
// item = [productName, productGroup]
// Product Group options: narrowed to the groups of the selected product names (all when none selected)
const productGroups = useMemo(
  () => {
    const src = selectedProducts.length
      ? productDetail.filter(item => selectedProducts.includes(item[0]))
      : productDetail;
    return [...new Set(src.map(item => item[1]).filter(Boolean))];
  },
  [productDetail, selectedProducts]
);

// Product Name options: narrowed to the products of the selected groups (all when none selected)
const filteredProductDetail = useMemo(
  () => selectedProductGroups.length
    ? productDetail.filter(item => selectedProductGroups.includes(item[1]))
    : productDetail,
  [productDetail, selectedProductGroups]
);

const productNames = useMemo(
  () => [...new Set(filteredProductDetail.map(item => item[0]).filter(Boolean))],
  [filteredProductDetail]
);

// ── ProductName-wise SUM(Value) report (separate, reusable) ──
const [productTotals,        setProductTotals]        = useState([]);
const [productTotalsLoading, setProductTotalsLoading] = useState(false);
const productTotalsReqId = useRef(0);

const fetchProductTotals = (filters) => {
  const reqId = ++productTotalsReqId.current;   // ignore stale responses if filters change quickly
  setProductTotalsLoading(true);
  fetchUnitComponentReportSeprateProductMMPDashboard(filters)
    .then(res => {
      if (reqId !== productTotalsReqId.current) return;
      setProductTotals(Array.isArray(res.data) ? res.data : []);
    })
    .catch(err => {
      if (reqId !== productTotalsReqId.current) return;
      console.error("Product-wise total value fetch failed:", err);
      setProductTotals([]);
    })
    .finally(() => {
      if (reqId === productTotalsReqId.current) setProductTotalsLoading(false);
    });
};

// ── Product-wise average value (fetchProductWiseAverageValueMMPUnitconsumptionDashboard) ──
const [productAverages,        setProductAverages]        = useState([]);
const [productAveragesLoading, setProductAveragesLoading] = useState(false);
const productAveragesReqId = useRef(0);
const [productAveragesRequested, setProductAveragesRequested] = useState(false); // false until filters are applied

const fetchProductAverages = (filters) => {
  const reqId = ++productAveragesReqId.current;   // ignore stale responses if filters change quickly
  setProductAveragesRequested(true);
  setProductAveragesLoading(true);
  fetchProductWiseAverageValueMMPUnitconsumptionDashboard(filters)
    .then(res => {
      if (reqId !== productAveragesReqId.current) return;
      setProductAverages(Array.isArray(res.data) ? res.data : []);
    })
    .catch(err => {
      if (reqId !== productAveragesReqId.current) return;
      console.error("Product-wise average value fetch failed:", err);
      setProductAverages([]);
    })
    .finally(() => {
      if (reqId === productAveragesReqId.current) setProductAveragesLoading(false);
    });
};

// rows for the chart: { name, avg, total, qty } — null / undefined values become 0 (still shown)
const avgRows = useMemo(
  () => (Array.isArray(productAverages) ? productAverages : []).map(r => ({
    name:  String(r?.productName ?? r?.productname ?? "—"),
    avg:   Number(r?.averageValue ?? r?.averagevalue ?? 0) || 0,
    total: Number(r?.totalCost ?? r?.totalcost ?? 0) || 0,
    qty:   Number(r?.totalRepairedQty ?? r?.totalrepairedQty ?? r?.totalrepairedqty ?? 0) || 0,
  })),
  [productAverages]
);

const avgChartRef     = useRef(null);
const avgChartInst    = useRef(null);
const avgScrollRef    = useRef(null);
const avgAxisLeftRef  = useRef(null);
const avgAxisRightRef = useRef(null);
const [avgViewportW, setAvgViewportW] = useState(0);

// view controls for this chart (independent of the monthly chart's): same options + Repaired Qty toggle
const [prodMode,    setProdMode]    = useState("ALL");
const [prodShowQty, setProdShowQty] = useState(true);
const prodModeRef    = useRef("ALL");
const prodShowQtyRef = useRef(true);

const destroyAvgChart = () => {
  if (avgChartInst.current) { avgChartInst.current.destroy(); avgChartInst.current = null; }
};

const buildAvgChart = (rows) => {
  destroyAvgChart();
  if (!avgChartRef.current || rows.length === 0) return;

  const costAllZero = rows.every(r => r.total === 0 && r.avg === 0);
  const qtyAllZero  = rows.every(r => r.qty === 0);
  const fmtCostShort = v => {
    const n = Number(v) || 0;
    if (Math.abs(n) >= 1_000_000) return "€" + (n / 1_000_000).toFixed(1) + "M";
    if (Math.abs(n) >= 1000)      return "€" + (n / 1000).toFixed(1) + "K";
    return "€" + n.toFixed(0);
  };

  // value above each visible bar (zero → "€0" / "€0.00" / "0"); font shrinks to fit the bar slot
  const valueLabels = {
    id: "ucdProdValueLabels",
    afterDatasetsDraw(chart) {
      const products = chart.data.labels.length || 1;
      const visibleSets = chart.data.datasets.filter((_, i) => chart.isDatasetVisible(i)).length || 1;
      const slot = (chart.chartArea.width / products) / visibleSets;   // px per bar
      if (slot < 20) return;
      const baseSize = slot >= 45 ? 13 : slot >= 32 ? 12 : 10;
      const maxW = slot - 2;
      const { ctx } = chart;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      chart.data.datasets.forEach((ds, di) => {
        const meta = chart.getDatasetMeta(di);
        if (meta.hidden) return;
        ctx.fillStyle = ds.labelColor;
        meta.data.forEach((bar, i) => {
          const text = String(ds.valueFormat(ds.data[i] || 0));
          let size = baseSize;
          ctx.font = `700 ${size}px "Segoe UI", sans-serif`;
          while (ctx.measureText(text).width > maxW && size > 8) {
            size -= 1;
            ctx.font = `700 ${size}px "Segoe UI", sans-serif`;
          }
          if (ctx.measureText(text).width > maxW) return;
          drawValueLabel(ctx, text, bar.x, bar.y - 3, ds.labelColor || ds.backgroundColor, ds.labelBg);
        });
      });
      ctx.restore();
    }
  };

  // frozen left (€) and right (qty) axes — same technique as the monthly chart
  const stickyAxes = {
    id: "ucdProdStickyAxes",
    afterDatasetsDraw(chart) {
      const src = chart.canvas;
      const ratio = chart.width ? src.width / chart.width : 1;
      const paint = (cv, fromX, w) => {
        if (!cv) return;
        if (w <= 1) { cv.style.display = "none"; return; }
        const pw = Math.round(w * ratio);
        const ph = src.height;
        if (cv.width !== pw)  cv.width  = pw;
        if (cv.height !== ph) cv.height = ph;
        cv.style.width   = `${w}px`;
        cv.style.height  = `${chart.height}px`;
        cv.style.display = "block";
        const c = cv.getContext("2d");
        c.fillStyle = "#fff";
        c.fillRect(0, 0, pw, ph);
        c.drawImage(src, Math.round(fromX * ratio), 0, pw, ph, 0, 0, pw, ph);
      };
      const l = Math.ceil(chart.chartArea.left);
      const r = Math.floor(chart.chartArea.right);
      paint(avgAxisLeftRef.current,  0, l);
      paint(avgAxisRightRef.current, r, chart.width - r);
    }
  };

  const tickFont      = c => ({ size: c.chart.width < 500 ? 10 : 12, weight: "700", family: "Segoe UI, sans-serif" });
  const axisTitleFont = c => ({ size: c.chart.width < 500 ? 11 : 14, weight: "700", family: "Segoe UI, sans-serif" });
  const barStyle = { borderRadius: 6, borderSkipped: false, categoryPercentage: 0.78, barPercentage: 0.9, maxBarThickness: 40 };

  // tooltip: all three values for the product, even for series switched off in the view selector
  const SERIES = [
    { label: "Total Cost",          key: "total", fmt: fmtFull },
    { label: "Average Cost / Unit", key: "avg",   fmt: fmtFull },
    { label: "Total Repaired Qty",  key: "qty",   fmt: fmtQty  },
  ];

  avgChartInst.current = new Chart(avgChartRef.current, {
    type: "bar",
    data: {
      labels: rows.map(r => r.name),
      datasets: [
        { // 0 — Total Cost (left € axis)
          label: "Total Cost (€)",
          data: rows.map(r => r.total),
          backgroundColor: barGradient(BAR_GRADIENTS.total),
          hoverBackgroundColor: BAR_HOVER.total,
          labelColor: BAR_LABEL.total,
          valueFormat: fmtAvgValue,   // bar label: €x,xxx.xx (axis ticks keep fmtCostShort)
          yAxisID: "y",
          hidden: !isTotalVisible(prodModeRef.current),
          ...barStyle,
        },
        { // 1 — Average Cost per Unit (left € axis)
          label: "Average Cost / Unit (€)",
          data: rows.map(r => r.avg),
          backgroundColor: barGradient(BAR_GRADIENTS.avg),
          hoverBackgroundColor: BAR_HOVER.avg,
          labelBg: AVG_LABEL_BG,
          labelColor: BAR_LABEL.avg,
          valueFormat: fmtAvgValue,
          yAxisID: "y",
          hidden: !isAvgVisible(prodModeRef.current),
          ...barStyle,
        },
        { // 2 — Total Repaired Qty (right qty axis)
          label: "Total Repaired Qty",
          data: rows.map(r => r.qty),
          backgroundColor: barGradient(BAR_GRADIENTS.qty),
          hoverBackgroundColor: BAR_HOVER.qty,
          labelColor: BAR_LABEL.qty,
          valueFormat: fmtQty,
          yAxisID: "y1",
          hidden: !prodShowQtyRef.current,
          ...barStyle,
        },
      ]
    },
    plugins: [valueLabels, stickyAxes],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },      // HTML legend above the chart
        datalabels: { display: false },
        tooltip: {
          backgroundColor: "#0f0720",
          titleColor: "#a78bfa",
          bodyColor: "#e8d8f8",
          padding: 12,
          cornerRadius: 10,
          usePointStyle: true,
          callbacks: {
            title: items => rows[items[0].dataIndex]?.name ?? "",            // full product name
            label: item  => {
              const s = SERIES[item.datasetIndex];
              return s ? `${s.label}: ${s.fmt(item.raw)}` : String(item.raw);
            },
            // values of series that are currently hidden, so the tooltip always lists all three
            afterBody: items => {
              const row = rows[items[0]?.dataIndex];
              if (!row) return [];
              const shown = new Set(items.map(i => i.datasetIndex));
              return SERIES.filter((_, i) => !shown.has(i)).map(s => `${s.label}: ${s.fmt(row[s.key])}`);
            },
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: "#E2E8F0" },
          ticks: {
            autoSkip: false,
            maxRotation: 45,
            minRotation: 0,
            color: "#0F172A",
            font: tickFont,
            callback(value) { return shortProductName(String(this.getLabelForValue(value))); }
          }
        },
        y: {
          display: "auto",                 // hides itself when no cost series is visible
          position: "left",
          beginAtZero: true,
          grace: "8%",
          suggestedMax: costAllZero ? 1 : undefined,
          border: { display: false },
          grid: { color: "rgba(148,163,184,0.2)", drawTicks: false },
          title: { display: true, text: "Cost (€)", color: BAR_COLORS.total, font: axisTitleFont },
          ticks: { color: "#0F172A", padding: 6, font: tickFont, callback: v => fmtCostShort(v) }
        },
        y1: {
          display: "auto",                 // hides itself when Repaired Qty is switched off
          position: "right",
          beginAtZero: true,
          grace: "8%",
          suggestedMax: qtyAllZero ? 1 : undefined,
          border: { display: false },
          grid: { drawOnChartArea: false, drawTicks: false },
          title: { display: true, text: "Repaired Qty", color: BAR_COLORS.qty, font: axisTitleFont },
          ticks: { color: "#0F172A", padding: 6, precision: 0, font: tickFont, callback: v => fmtQty(v) }
        }
      }
    }
  });
};

// apply this chart's view selection to the live chart (no rebuild, no refetch)
useEffect(() => {
  prodModeRef.current    = prodMode;
  prodShowQtyRef.current = prodShowQty;
  const ch = avgChartInst.current;
  if (!ch) return;
  ch.setDatasetVisibility(0, isTotalVisible(prodMode));
  ch.setDatasetVisibility(1, isAvgVisible(prodMode));
  ch.setDatasetVisibility(2, prodShowQty);
  ch.update();
}, [prodMode, prodShowQty]);

// (re)build when the data arrives / filters change
useEffect(() => {
  if (productAveragesLoading) { destroyAvgChart(); return; }
  buildAvgChart(avgRows);
}, [avgRows, productAveragesLoading]);

// destroy on unmount
useEffect(() => () => destroyAvgChart(), []);

// viewport width → products per view + scroll width
useEffect(() => {
  const el = avgScrollRef.current;
  if (!el || typeof ResizeObserver === "undefined") return;
  const ro = new ResizeObserver(entries => setAvgViewportW(Math.floor(entries[0].contentRect.width)));
  ro.observe(el);
  return () => ro.disconnect();
}, [productAveragesLoading, avgRows.length]);   // scroll box re-mounts after loading / empty states

  const fetchDashboard = (productname, fromMonthYear, productgroup, toMonthYear, options = {}) => {
  setLoading(true);
  setDrillMonth(null);
  setDrillData(null);

  // identical filter criteria for both APIs (accepts single values or arrays)
  const filters = buildFilterPayload(productname, fromMonthYear, productgroup, toMonthYear);

  // new API — runs alongside, independent of the existing call
  if (ENABLE_PRODUCT_TOTALS_REPORT) fetchProductTotals(filters);

  // product-wise average value — same payload, runs alongside the main dashboard call
  // (skipped on the initial page load; called whenever the user applies / changes filters)
  if (!options.skipProductAverages) fetchProductAverages(filters);

  getUnitcompoenentDetailFilterMMPDashboard(0, 100, filters)
    .then(res => {
      const content = res.data?.content || [];
      setDashboardData(content);
    })
    .finally(() => setLoading(false));
};

  // const aggregateAndSetState = (content, isDrill = false) => {
  //   if (!content || content.length === 0) {
  //     setPieLegendData({ dtl: 0, ptl: 0, total: 0, avg: 0 });
  //     setDonutLegendData({});
  //     if (isDrill) setDrillData(null);
  //     return;
  //   }

  //   const aggDTL   = content.reduce((s, r) => s + (Number(r.dtlIssuanceCost)    || 0), 0);
  //   const aggPTL   = content.reduce((s, r) => s + (Number(r.ptlIssuanceCost)    || 0), 0);
  //   const aggTotal = content.reduce((s, r) => s + (Number(r.totalCost)          || 0), 0);
  //   const aggAvg   = content.reduce((s, r) => s + (Number(r.averageCostPerUnit) || 0), 0) / content.length;

  //   const rtbAgg = {};
  //   content.forEach(r => {
  //     if (!r.requesterTypeBreakdown) return;
  //     Object.entries(r.requesterTypeBreakdown).forEach(([k, v]) => {
  //       rtbAgg[k] = (rtbAgg[k] || 0) + (Number(v) || 0);
  //     });
  //   });

  //   setPieLegendData({ dtl: aggDTL, ptl: aggPTL, total: aggTotal, avg: aggAvg });
  //   setDonutLegendData({ ...rtbAgg });

  //   if (isDrill) {
  //     setDrillData({ dtl: aggDTL, ptl: aggPTL, total: aggTotal, avg: aggAvg });
  //   }
  // };

//   const aggregateAndSetState = (content, isDrill = false) => {
//   if (!content || content.length === 0) {
//     setPieLegendData({ dtl: 0, ptl: 0, total: 0, avg: 0, other: 0, sub: 0 });
//     setDonutLegendData({});
//     if (isDrill) setDrillData(null);
//     return;
//   }

//   const aggDTL   = content.reduce((s, r) => s + (Number(r.dtlIssuanceCost)    || 0), 0);
//   const aggPTL   = content.reduce((s, r) => s + (Number(r.ptlIssuanceCost)    || 0), 0);
//   const aggTotal = content.reduce((s, r) => s + (Number(r.totalCost)          || 0), 0);
//   const aggOther = content.reduce((s, r) => s + (Number(r.otherCost)          || 0), 0); // ← new
//   const aggSub   = content.reduce((s, r) => s + (Number(r.subModuleCost)      || 0), 0); // ← new
//   const aggAvg   = content.reduce((s, r) => s + (Number(r.averageCostPerUnit) || 0), 0) / content.length;

//   const rtbAgg = {};
//   content.forEach(r => {
//     if (!r.requesterTypeBreakdown) return;
//     Object.entries(r.requesterTypeBreakdown).forEach(([k, v]) => {
//       rtbAgg[k] = (rtbAgg[k] || 0) + (Number(v) || 0);
//     });
//   });

//   setPieLegendData({ dtl: aggDTL, ptl: aggPTL, total: aggTotal, avg: aggAvg, other: aggOther, sub: aggSub });
//   setDonutLegendData({ ...rtbAgg });

//   if (isDrill) {
//     setDrillData({ dtl: aggDTL, ptl: aggPTL, total: aggTotal, avg: aggAvg, other: aggOther, sub: aggSub });
//   }
// };


const aggregateAndSetState = (content, isDrill = false) => {
  if (!content || content.length === 0) {
    setPieLegendData({ dtl: 0, ptl: 0, total: 0, avg: 0, other: 0, sub: 0, qty: 0  });
    setDonutLegendData({});
    if (isDrill) setDrillData(null);
    return;
  }

  const aggDTL   = content.reduce((s, r) => s + (Number(r.dtlIssuanceCost) || 0), 0);
  const aggPTL   = content.reduce((s, r) => s + (Number(r.ptlIssuanceCost) || 0), 0);
  const aggTotal = content.reduce((s, r) => s + (Number(r.totalCost)       || 0), 0);
  const aggOther = content.reduce((s, r) => s + (Number(r.otherCost)       || 0), 0);
  const aggSub   = content.reduce((s, r) => s + (Number(r.subModuleCost)   || 0), 0);
 // ...existing aggDTL, aggPTL, aggTotal, aggOther, aggSub, aggAvg...
  const aggQty = content.reduce((s, r) => s + (Number(r.totalrepairedQty) || 0), 0); // ← new
  // display-only: overall repaired qty (per row from the API, null → 0); not used in any cost calculation
  const aggOverallQty = content.reduce((s, r) => s + (Number(r.overallRepairedQty) || 0), 0);

  const aggAvg = computeAverageCost(content);

  // ✅ single source of truth for "avg cost/unit"
  // const aggAvg = computeAvgOfAverages(content);

  const rtbAgg = {};
  content.forEach(r => {
    if (!r.requesterTypeBreakdown) return;
    Object.entries(r.requesterTypeBreakdown).forEach(([k, v]) => {
      rtbAgg[k] = (rtbAgg[k] || 0) + (Number(v) || 0);
    });
  });

  setPieLegendData({ dtl: aggDTL, ptl: aggPTL, total: aggTotal, avg: aggAvg, other: aggOther, sub: aggSub, qty: aggQty  });
  setDonutLegendData({ ...rtbAgg });

  if (isDrill) {
    setDrillData({ dtl: aggDTL, ptl: aggPTL, total: aggTotal, avg: aggAvg, other: aggOther, sub: aggSub, qty: aggQty, overallQty: aggOverallQty });
  }
};

const buildBarChart = () => {
  if (barChartInst.current) {
    barChartInst.current.destroy();
    barChartInst.current = null;
  }

  if (!barRef.current) return;

  // GROUP ALL PRODUCTS BY MONTH
  const monthlyMap = {};

  dashboardDataRef.current
    .filter(r => r.monthYear)
    .forEach(r => {
      const month = r.monthYear;

      if (!monthlyMap[month]) {
        monthlyMap[month] = {
          monthYear: month,
          totalCost: 0,
          totalrepairedQty: 0,
          averageCostPerUnit: 0,
          rowCount: 0
        };
      }

      // monthlyMap[month].totalCost += Number(r.totalCost) || 0;
      // monthlyMap[month].totalrepairedQty += Number(r.totalrepairedQty) || 0;

      monthlyMap[month].totalCost += Number(r.totalCost) || 0;
      monthlyMap[month].totalrepairedQty += Number(r.totalrepairedQty) || 0;
      // Keep average based on product rows
      if (Number(r.totalrepairedQty) > 0) {
        monthlyMap[month].averageCostPerUnit +=
          Number(r.averageCostPerUnit) || 0;

        monthlyMap[month].rowCount++;
      }
    });

  const data = Object.values(monthlyMap)
  .map(r => ({
    ...r,
    averageCostPerUnit:
      r.totalrepairedQty > 0
        ? r.totalCost / r.totalrepairedQty
        : 0
  }))
  .sort((a, b) => a.monthYear.localeCompare(b.monthYear));

  const labels = data.map(r => periodLabel(r.monthYear));

  const COST_COLOR = BAR_COLORS.total;
  const QTY_COLOR  = BAR_COLORS.qty;

  const fmtAvg = v => "€" + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // bar value label (display only): cost with exactly two decimals
  const shortCost = v => {
    const n = Number(v) || 0;
    return "€" + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Draws the value above each bar (no external plugin dependency).
  // Font size follows the space each bar gets; hidden only when there's no room.
  const barValueLabels = {
    id: "ucdBarValueLabels",
    afterDatasetsDraw(chart) {
      const months = chart.data.labels.length || 1;
      const visibleSets = chart.data.datasets.filter((_, i) => chart.isDatasetVisible(i)).length || 1;
      const slot = (chart.chartArea.width / months) / visibleSets;   // px per bar
      if (slot < 22) return;
      const baseSize = slot >= 45 ? 13 : slot >= 32 ? 12 : 10;
      const maxW = slot - 2;                 // a label may not spill onto the neighbouring bar
      const { ctx } = chart;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      chart.data.datasets.forEach((ds, di) => {
        const meta = chart.getDatasetMeta(di);
        if (meta.hidden) return;
        ctx.fillStyle = ds.labelColor || ds.backgroundColor;
        meta.data.forEach((bar, i) => {
          const raw = ds.data[i];
          if (!raw) return;
          const text = String(ds.valueFormat ? ds.valueFormat(raw) : raw);
          // shrink the font until the label fits its own bar slot; skip it if it never does
          let size = baseSize;
          ctx.font = `700 ${size}px "Segoe UI", sans-serif`;
          while (ctx.measureText(text).width > maxW && size > 8) {
            size -= 1;
            ctx.font = `700 ${size}px "Segoe UI", sans-serif`;
          }
          if (ctx.measureText(text).width > maxW) return;
          drawValueLabel(ctx, text, bar.x, bar.y - 3, ds.labelColor || ds.backgroundColor, ds.labelBg);
        });
      });
      ctx.restore();
    }
  };

  // Frozen Y-axes (visual only): after bars + value labels are drawn (before the tooltip),
  // copy the left axis strip [0 → chartArea.left] and the right axis strip
  // [chartArea.right → width] onto two overlay canvases that stay fixed at the edges of
  // the scroll viewport. Bars then scroll underneath while both axes stay put.
  const stickyAxes = {
    id: "ucdStickyAxes",
    afterDatasetsDraw(chart) {
      const src = chart.canvas;
      const ratio = chart.width ? src.width / chart.width : 1;   // device-pixel ratio
      const { left, right } = chart.chartArea;
      const paint = (cv, fromX, w) => {
        if (!cv) return;
        if (w <= 1) { cv.style.display = "none"; return; }
        const pw = Math.round(w * ratio);
        const ph = src.height;
        if (cv.width !== pw)  cv.width  = pw;
        if (cv.height !== ph) cv.height = ph;
        cv.style.width   = `${w}px`;
        cv.style.height  = `${chart.height}px`;
        cv.style.display = "block";
        const c = cv.getContext("2d");
        c.fillStyle = "#fff";
        c.fillRect(0, 0, pw, ph);
        c.drawImage(src, Math.round(fromX * ratio), 0, pw, ph, 0, 0, pw, ph);
      };
      const l = Math.ceil(left);
      const r = Math.floor(right);
      paint(axisLeftRef.current,  0, l);
      paint(axisRightRef.current, r, chart.width - r);
    }
  };

  const tickFont = c => ({ size: c.chart.width < 500 ? 10 : 12, weight: "700", family: "Segoe UI, sans-serif" });
  const axisTitleFont = c => ({ size: c.chart.width < 500 ? 11 : 14, weight: "700", family: "Segoe UI, sans-serif" });

  barChartInst.current = new Chart(barRef.current, {
    type: "bar",

    data: {
      labels,

      datasets: [
        // LEFT bar — existing DTL + PTL total cost (unchanged calculation)
        {
          label: "Total Cost (€)",
          data: data.map(r => r.totalCost || 0),
          backgroundColor: barGradient(BAR_GRADIENTS.total),
          hoverBackgroundColor: BAR_HOVER.total,
          labelColor: BAR_LABEL.total,
          borderRadius: 6,
          borderSkipped: false,
          categoryPercentage: 0.78,
          barPercentage: 0.9,
          maxBarThickness: 40,
          yAxisID: "y",
          valueFormat: shortCost,
          hidden: !isTotalVisible(chartModeRef.current),
        },
        // MIDDLE bar — existing month-wise average cost / unit (left € axis)
        {
          label: "Average Cost / Unit (€)",
          data: data.map(r => r.averageCostPerUnit || 0),
          backgroundColor: barGradient(BAR_GRADIENTS.avg),
          hoverBackgroundColor: BAR_HOVER.avg,
          labelBg: AVG_LABEL_BG,
          labelColor: BAR_LABEL.avg,
          borderRadius: 6,
          borderSkipped: false,
          categoryPercentage: 0.78,
          barPercentage: 0.9,
          maxBarThickness: 40,
          yAxisID: "y",
          valueFormat: fmtAvg,
          hidden: !isAvgVisible(chartModeRef.current),
        },
        // RIGHT bar — monthly repaired qty (right quantity axis)
        {
          label: "Repaired Qty",
          data: data.map(r => r.totalrepairedQty || 0),
          backgroundColor: barGradient(BAR_GRADIENTS.qty),
          hoverBackgroundColor: BAR_HOVER.qty,
          labelColor: BAR_LABEL.qty,
          borderRadius: 6,
          borderSkipped: false,
          categoryPercentage: 0.78,
          barPercentage: 0.9,
          maxBarThickness: 40,
          yAxisID: "y1",
          valueFormat: fmtQty,
          hidden: !showQtyRef.current,
        }
      ]
    },

    plugins: [barValueLabels, stickyAxes],

    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      interaction: { mode: "index", intersect: false },

      plugins: {
        legend: {
          // shown as an HTML legend above the scroll area (the in-canvas one scrolled out of view)
          display: false,
          position: "top",
          align: "end",
          // visibility is driven by the view selector / Repaired Qty toggle above the chart
          onClick: () => {},
          labels: {
            usePointStyle: true,
            pointStyle: "rectRounded",
            boxWidth: 10,
            boxHeight: 10,
            padding: 14,
            color: "#475569",
            font: { size: 11, weight: "600", family: "Segoe UI, sans-serif" }
          }
        },

        datalabels: {
          display: false
        },

        tooltip: {
          backgroundColor: "#0f0720",
          titleColor: "#a78bfa",
          bodyColor: "#e8d8f8",
          footerColor: "#f9a8d4",
          padding: 12,
          cornerRadius: 10,
          usePointStyle: true,

          callbacks: {
            title: ctx => ctx[0].label,

            label: ctx => {
              if (ctx.dataset.label === "Total Cost (€)") {
                return `Total Cost: ${fmtFull(ctx.raw)}`;
              }

              if (ctx.dataset.label === "Average Cost / Unit (€)") {
                return `Avg Cost / Unit: ${fmtFull(ctx.raw)}`;
              }

              if (ctx.dataset.label === "Repaired Qty") {
                return `Repaired Qty: ${fmtQty(ctx.raw)}`;
              }

              return ctx.raw;
            }
          }
        }
      },

      // onClick: (evt, elements) => {
      //   if (elements.length > 0) {
      //     const idx = elements[0].index;
      //     const monthYear = data[idx]?.monthYear;

      //     if (!monthYear) return;

      //     setDrillMonth(periodLabel(monthYear));

      //     setDrillLoading(true);

      //     setCurrentFilter({
      //       productname: selectedProductRef.current || "",
      //       productgroup: selectedProductGroup || "",
      //       monthYear: monthYear
      //     });

      //     getUnitcompoenentDetailFilterMMPDashboard(0, 100, {
      //       productname: selectedProductRef.current || "",
      //       productgroup: selectedProductGroup || "",
      //       monthYear: monthYear,
      //       search: null
      //     })
      //       .then(res => {
      //         const content = res.data?.content || [];
      //         aggregateAndSetState(content, true);
      //       })
      //       .finally(() => setDrillLoading(false));
      //   }
      // },

      scales: {
        x: {
          grid: { display: false },
          border: { color: "#E2E8F0" },
          ticks: {
            autoSkip: false,
            maxRotation: 45,
            minRotation: 0,
            color: "#0F172A",
            font: tickFont,
            callback: (value, index) => periodAxisLabel(data[index]?.monthYear)
          }
        },

        y: {
          display: "auto",   // hides itself when no cost series is visible
          position: "left",
          beginAtZero: true,
          grace: "8%",
          border: { display: false, dash: [4, 4] },
          grid: { color: "rgba(148,163,184,0.2)", drawTicks: false },
          title: { display: true, text: "Cost (€)", color: COST_COLOR, font: axisTitleFont },
          ticks: {
            color: "#0F172A",
            padding: 6,
            font: tickFont,
            callback: value => {
              if (value >= 1000)
                return "€" + (value / 1000).toFixed(0) + "K";

              return "€" + value;
            }
          }
        },

        y1: {
          display: "auto",   // hides itself when Repaired Qty is switched off
          position: "right",
          beginAtZero: true,
          grace: "8%",
          border: { display: false },
          grid: { drawOnChartArea: false, drawTicks: false },
          title: { display: true, text: "Repaired Qty", color: QTY_COLOR, font: axisTitleFont },
          ticks: {
            color: "#0F172A",
            padding: 6,
            precision: 0,
            font: tickFont,
            callback: value => fmtQty(value)
          }
        }
      }
    }
  });
};
  const buildDonutChart = (rtbAgg) => {
    if (!donutRef.current) return;
    const rtKeys  = Object.keys(rtbAgg);
    const rtVals  = rtKeys.map(k => rtbAgg[k]);
    const rtTotal = rtVals.reduce((s, v) => s + v, 0);

    donutChartInst.current = new Chart(donutRef.current, {
      type: "doughnut",
      data: {
        labels: rtKeys,
        datasets: [{
          data: rtVals,
          backgroundColor: DONUT_COLORS.slice(0, rtKeys.length),
          borderWidth: 3,
          borderColor: "white",
          hoverOffset: 10
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "72%",
        animation: { duration: 500 },
        plugins: {
          legend:     { display: false },
          datalabels: { display: false },
          tooltip: {
            backgroundColor: "#0f0720",
            titleColor: "#ffffff",
            bodyColor: "#c4b5fd",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: ctx => {
                const pct = rtTotal > 0 ? ((ctx.raw / rtTotal) * 100).toFixed(1) : 0;
                return `  ${ctx.label}: ${fmtFull(ctx.raw)} (${pct}%)`;
              }
            }
          }
        }
      }
    });
  };

  const buildPieChart = (data) => {
    if (!pieRef.current) return;
    const vals = [data.dtl, data.ptl, data.total, data.avg];

    pieChartInst.current = new Chart(pieRef.current, {
      type: "pie",
      data: {
        labels: PIE_LABELS,
        datasets: [{
          data: vals,
          backgroundColor: PIE_COLORS,
          borderWidth: 3,
          borderColor: "white",
          hoverOffset: 10
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 500 },
        plugins: {
          legend:     { display: false },
          datalabels: { display: false },
          tooltip: {
            backgroundColor: "#0f0720",
            titleColor: "#fff",
            bodyColor: "#e8d8f8",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: ctx => `  ${ctx.label}: ${fmtFull(ctx.raw)}`
            }
          }
        }
      }
    });
  };

//   const totalDTL  = dashboardData.reduce((s, r) => s + (r.dtlIssuanceCost    || 0), 0);
//   const totalPTL  = dashboardData.reduce((s, r) => s + (r.ptlIssuanceCost    || 0), 0);
//   const totalCost = dashboardData.reduce((s, r) => s + (r.totalCost          || 0), 0);
//   const totalOther = dashboardData.reduce((s, r) => s + (r.otherCost          || 0), 0); 
// const totalSub   = dashboardData.reduce((s, r) => s + (r.subModuleCost      || 0), 0); 
//   const avgCPU    = dashboardData.length
//     ? dashboardData.reduce((s, r) => s + (r.averageCostPerUnit || 0), 0) / dashboardData.length
//     : 0;

const totalDTL   = dashboardData.reduce((s, r) => s + (r.dtlIssuanceCost || 0), 0);
const totalPTL   = dashboardData.reduce((s, r) => s + (r.ptlIssuanceCost || 0), 0);
const totalCost  = dashboardData.reduce((s, r) => s + (r.totalCost       || 0), 0);
const totalOther = dashboardData.reduce((s, r) => s + (r.otherCost       || 0), 0);
const totalSub   = dashboardData.reduce((s, r) => s + (r.subModuleCost   || 0), 0);
const totalQty   = dashboardData.reduce((s, r) => s + (Number(r.totalrepairedQty) || 0), 0); // ← add this
// display-only (Repaired Qty card): overall repaired qty from the same response, null → 0
const totalOverallQty = dashboardData.reduce((s, r) => s + (Number(r.overallRepairedQty) || 0), 0);
const avgCPU = computeAverageCost(dashboardData);
// ✅ same helper — guarantees this always matches pieLegendData.avg for the same dataset
// const avgCPU = computeAvgOfAverages(dashboardData);

  // const source = drillData || { dtl: totalDTL, ptl: totalPTL, total: totalCost, avg: avgCPU };

  const source = drillData || { dtl: totalDTL, ptl: totalPTL, total: totalCost, avg: avgCPU, other: totalOther, sub: totalSub, qty: totalQty, overallQty: totalOverallQty };

  // const metricValues = {
  //   dtl: fmtFull(source.dtl),
  //   ptl: fmtFull(source.ptl),
  //   tot: fmtFull(source.total),
  //   avg: fmtFull(source.avg)
  // };


const metricValues = {
  dtl:   fmtFull(source.dtl),
  ptl:   fmtFull(source.ptl),
  tot:   fmtFull(source.total),
  avg:   fmtFull(source.avg),
  other: fmtFull(source.other || 0), // ← new
  sub:   fmtFull(source.sub   || 0), // ← new
  qty:   fmtQty(source.qty),
  overallQty: fmtQty(source.overallQty)   // display-only, shown beside Repaired Qty
};

  const donutLegendTotal = Object.values(donutLegendData).reduce((s, v) => s + v, 0);

  // const handleClearDrill = () => {
  //   setDrillMonth(null);
  //   setDrillData(null);
  //   aggregateAndSetState(dashboardData);
  //   if (barChartInst.current) {
  //     barChartInst.current.data.datasets[0].backgroundColor =
  //       dashboardData.map(() => "#7c3aed");
  //     barChartInst.current.update();
  //   }
  // };
  const handleClearDrill = () => {
  setDrillMonth(null);
  setDrillData(null);
  setSelectedProducts([]);
  setSelectedProductGroups([]);
  setFromMonth("");
  setToMonth("");
  setMonthError("");
  const currentYear = new Date().getFullYear();
  fetchDashboard([], currentYear.toString(), []); // ← reload default data
  setCurrentFilter(buildFilterPayload([], currentYear.toString(), []));
  if (barChartInst.current) {
    barChartInst.current.data.datasets[0].backgroundColor =
      dashboardData.map(() => "#7c3aed");
    barChartInst.current.update();
  }
};

const getDateRangeFromFilter = (monthYear) => {
  if (!monthYear) {
    const y = new Date().getFullYear();
    return { startDate: `${y}-01-01`, endDate: `${y + 1}-01-01` };
  }
  const parts = monthYear.split("-");
  if (parts.length === 1) {
    // year only, e.g. "2026"
    const y = Number(parts[0]);
    return { startDate: `${y}-01-01`, endDate: `${y + 1}-01-01` };
  }
  // "yyyy-MM"
  const [year, month] = parts.map(Number);
  const start = new Date(year, month - 1, 1);
  const end   = new Date(year, month, 1);
  const fmt = d => d.toISOString().split("T")[0];
  return { startDate: fmt(start), endDate: fmt(end) };
};

const [downloadingPTL, setDownloadingPTL] = useState(false);
// which card's download is in progress (for the ⏳ indicator)
const [downloadingKey, setDownloadingKey] = useState(null);

// Cards that show a download icon → downloadType sent to download-ptlCostValidation
const CARD_DOWNLOADS = {
  other: { type: "DTL", requesterType: "Others",     title: "Download DTL issuance cost details" },
  sub:   { type: "DTL", requesterType: "Sub module", title: "Download sub module cost details" },
  ptl:   { type: "PTL", title: "Download PTL cost validation details" },
};


// Download is allowed only when at least one filter is applied: Product Name(s), Product Group(s),
// or a From Month/Year month (To only exists together with From). The automatic year-only
// default ("2026" on first load / current year after Reset) is not a user selection.
const MSG_DOWNLOAD_FILTER =
  "Please select and apply at least one filter (Product Name, Product Group, or From Month/Year) before downloading.";
const hasDownloadFilter = (f) =>
  (Array.isArray(f?.productnames)  && f.productnames.length  > 0) ||
  (Array.isArray(f?.productgroups) && f.productgroups.length > 0) ||
  /^\d{4}-\d{2}$/.test(f?.fromMonthYear || "");
const canDownload = hasDownloadFilter(currentFilter);

const handleDownloadPTL = (downloadType, requesterType) => {
   console.log("downloadType",downloadType); // PTL
  if (!hasDownloadFilter(currentFilter)) {
    alert(MSG_DOWNLOAD_FILTER);
    return;
  }
  // Download uses the CURRENTLY APPLIED filters (currentFilter = what the dashboard is showing),
  // not unapplied dropdown selections.
  const applied       = currentFilter || {};
  const productnames  = Array.isArray(applied.productnames)  ? applied.productnames  : [];
  const productgroups = Array.isArray(applied.productgroups) ? applied.productgroups : [];
  const fromMonthYear = applied.fromMonthYear || "";
  const toMonthYear   = fromMonthYear ? (applied.toMonthYear || "") : "";   // never To without From

  // single values — used only for the downloaded file name (not sent in the payload)
  const productname  = productnames.length  === 1 ? productnames[0]  : "";
  const productgroup = productgroups.length === 1 ? productgroups[0] : "";

  setDownloadingPTL(true);

  downloadPTLCostValidation({
    // full applied filter set — same shape as the dashboard payload
    productnames,
    productgroups,
    ...(fromMonthYear ? { fromMonthYear } : {}),
    ...(toMonthYear ? { toMonthYear } : {}),
    search: null,
    downloadType: downloadType,
    // only DTL card downloads send requesterType; PTL payload stays unchanged
    ...(requesterType ? { requesterType } : {})
  })
    .then(res => {
      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      const who    = productname || productgroup
        || (productnames.length ? `${productnames.length}Products`
          : productgroups.length ? `${productgroups.length}Groups` : "AllProducts");
      const period = fromMonthYear ? (toMonthYear ? `${fromMonthYear}_to_${toMonthYear}` : fromMonthYear) : "AllTime";
      const label  = `${who}_${period}`;
      const prefix = (downloadType || "PTL").toLowerCase();
      link.href = url;
      link.download = `${prefix}CostValidation_${label}.xlsx`;

      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    })
    .catch(err => {
      console.error("Download failed:", err);
      alert(`Failed to download ${downloadType || "PTL"} cost validation report.`);
    })
    .finally(() => { setDownloadingPTL(false); setDownloadingKey(null); });
};


const handleApply = () => {

  const hasProducts = selectedProducts.length > 0;
  const hasGroups   = selectedProductGroups.length > 0;

  // If both are selected, refresh/reset both filters (existing condition)
  if (hasProducts && hasGroups) {
    setSelectedProducts([]);
    setSelectedProductGroups([]);
    setFromMonth("");
    setToMonth("");
    setMonthError("");

    fetchDashboard([], "", []);

    setCurrentFilter(buildFilterPayload([], "", []));

    return;
  }

  // To Month/Year cannot be applied without From Month/Year
  if (toMonth && !fromMonth) {
    setMonthError(MSG_FROM_FIRST);
    alert(MSG_FROM_FIRST);
    return;
  }

  // To must not be earlier than From ("yyyy-MM" compares correctly as text)
  if (fromMonth && toMonth && toMonth < fromMonth) {
    const msg = "To Month/Year cannot be earlier than From Month/Year.";
    setMonthError(msg);
    alert(msg);
    return;
  }

  if (!hasProducts && !fromMonth && !hasGroups) {
    alert(
      "Please select at least one filter (Product Name, Product Group, or From Month/Year) before applying."
    );
    return;
  }

  setMonthError("");
  fetchDashboard(
    selectedProducts,
    fromMonth,
    selectedProductGroups,
    toMonth
  );

  setCurrentFilter(buildFilterPayload(selectedProducts, fromMonth, selectedProductGroups, toMonth));
};

// From changed: To options start at From; a To earlier than the new From is cleared.
const handleFromMonthChange = (value) => {
  if (value && toMonth && value > toMonth) {
    setMonthError("From Month/Year cannot be later than To Month/Year.");
    return;                       // keep the previous From
  }
  setFromMonth(value);
  setMonthError(!value && toMonth ? MSG_FROM_FIRST : "");
};

// To changed: only same-or-later than From; warn when From is still empty.
const handleToMonthChange = (value) => {
  if (value && fromMonth && value < fromMonth) {
    setMonthError("To Month/Year cannot be earlier than From Month/Year.");
    return;                       // keep the previous To
  }
  setToMonth(value);
  setMonthError(value && !fromMonth ? MSG_FROM_FIRST : "");
};

//  const handleApply = () => {
//   if (!selectedProduct && !selectedMonth && !selectedProductGroup) {
//     alert("Please select at least one filter (Product Name, Product Group, or Month & Year) before applying.");
//     return;
//   }
//   fetchDashboard(selectedProduct, selectedMonth, selectedProductGroup);
//   setCurrentFilter({ productname: selectedProduct, productgroup: selectedProductGroup, monthYear: selectedMonth });
// };



// const handleApply = () => {
//   // Product Name and Product Group cannot be selected together
//   if (selectedProduct && selectedProductGroup) {
//     alert("Please select either Product Name or Product Group, not both.");
//     return;
//   }

//   // Product Group requires Month & Year
//   if (selectedProductGroup && !selectedMonth) {
//     alert("Please select Month & Year when selecting Product Group.");
//     return;
//   }

//   // At least one filter is required
//   if (!selectedProduct && !selectedMonth && !selectedProductGroup) {
//     alert(
//       "Please select at least one filter (Product Name, Product Group, or Month & Year) before applying."
//     );
//     return;
//   }

//   fetchDashboard(
//     selectedProduct,
//     selectedMonth,
//     selectedProductGroup
//   );

//   setCurrentFilter({
//     productname: selectedProduct,
//     productgroup: selectedProductGroup,
//     monthYear: selectedMonth
//   });
// };



  
  const handleReset = () => {
  setSelectedProducts([]);
  setSelectedProductGroups([]);
  setFromMonth("");
  setToMonth("");
  setMonthError("");
  fetchDashboard([], "", []);
};

  // UI only: clicking anywhere on a filter chip focuses its input (opens the dropdown / month picker)
  const focusChipInput = (e) => {
    if (e.target.tagName === "INPUT" || e.target.closest(".product-dropdown-menu")) return;
    const input = e.currentTarget.querySelector("input");
    if (!input) return;
    input.focus();
    if (input.type === "month") { try { input.showPicker?.(); } catch { /* not supported */ } }
  };

  return (
    <div className="ucd-wrap">
 <LoadingOverlay loading={loading} />
      {/* Header band (title + filters) with the decorative blue stripes on the right */}
      <div className="ucd-hero">
      {/* Top bar */}
      <div className="ucd-topbar">
        <div className="ucd-topbar-left">
          {/* <div className="ucd-title">Unit Component Cost Dashboard</div> */}
          <div className="ucd-brand-logo-wrap">
            <img className="ucd-brand-logo" src={nokiaLogo} alt="Nokia" />
          </div>
          <span className="ucd-brand-divider" aria-hidden="true" />
          <div className="ucd-brand-text">
            <h1 className="ucd-page-title">Unit Component Cost Analysis</h1>
            <p className="ucd-page-sub">Cost Performance Overview &amp; Insights</p>
          </div>
    {/* <p style={{ margin:'1px 0 0', fontSize:9, color:'#2876e4', fontWeight:600, fontFamily:'Segoe UI, sans-serif' }}>
      Unit Component — Cost Analysis
    </p> */}
        </div>
        {/* <div className="ucd-topbar-right">
        
          {(drillMonth || selectedProduct || selectedMonth) && (
  <button className="ucd-btn-clear" onClick={handleClearDrill}>
    &#10005; Clear 
  </button>
)}
          {drillLoading && <div className="ucd-spinner" />}
          <div className="ucd-live-badge">
            <span className="ucd-live-dot" />Live Data
          </div>
        </div> */}
        <div className="ucd-topbar-right">
    {/* {(drillMonth || selectedProduct || selectedMonth) && ( */}
    {/* Clear button removed — the Reset button in the filter bar (same handleClearDrill) handles clearing. */}
    {drillLoading && <div className="ucd-spinner" />}
    
    <span className="ucd-date-pill">
      <CalendarDays size={18} strokeWidth={2.2} />
      {new Date().toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}
    </span>
  </div>

      </div>

      {/* Filter bar */}
      <div className="ucd-filter-bar">
        <div className="ucd-filter-group">
          {/* <div className="ucd-filter-item">
            <label className="ucd-filter-label">Product Name</label>
            <select
              className="ucd-filter-select"
              value={selectedProduct}
              onChange={e => setSelectedProduct(e.target.value)}
            >
              <option value="">All Products</option>
              {productDetail.map((item, idx) => (
                <option key={idx} value={item[0]}>{item[0]}</option>
              ))}
            </select>
          </div> */}
          {/* <div className="ucd-filter-item">
  <label className="ucd-filter-label">Product Name</label>

  <input
    className="ucd-filter-input"
    type="text"
    placeholder="Type product name..."
    value={selectedProduct}
    onChange={(e) => setSelectedProduct(e.target.value)}
    list="product-name-list"
  />

  <datalist id="product-name-list">
    {productDetail.map((item, idx) => (
      <option key={idx} value={item[0]}>
        {item[0]}
      </option>
    ))}
  </datalist>
</div> */}
<div className="ucd-filter-item product-filter ucd-fchip" onClick={focusChipInput}>
  <span className="ucd-fchip-icon"><Box size={22} strokeWidth={2.2} /></span>
  <div className="ucd-fchip-body">
    <label className="ucd-filter-label">Product Name</label>

    <MultiSelectDropdown
      options={productNames}
      selected={selectedProducts}
      onChange={(products) => {
        setSelectedProducts(products);
        // only one filter at a time: picking a product clears the group selection
        if (products.length) setSelectedProductGroups([]);
      }}
      allLabel="All Products"
    />
  </div>
  <ChevronDown className="ucd-fchip-chev" size={18} strokeWidth={2.4} />
</div>

<div className="ucd-filter-item product-filter ucd-fchip" onClick={focusChipInput}>
  <span className="ucd-fchip-icon"><Users size={22} strokeWidth={2.2} /></span>
  <div className="ucd-fchip-body">
    <label className="ucd-filter-label">Product Group</label>

    <MultiSelectDropdown
      options={productGroups}
      selected={selectedProductGroups}
      onChange={(groups) => {
        setSelectedProductGroups(groups);
        setSelectedProducts([]); // only one filter at a time: changing group resets product names
      }}
      allLabel="All Product Groups"
    />
  </div>
  <ChevronDown className="ucd-fchip-chev" size={18} strokeWidth={2.4} />
</div>
          <div className="ucd-filter-item ucd-fchip ucd-fchip-month" onClick={focusChipInput}>
            <span className="ucd-fchip-icon"><CalendarDays size={22} strokeWidth={2.2} /></span>
            <div className="ucd-fchip-body">
              <label className="ucd-filter-label">From Month/Year</label>
              {(() => {
                // While the loaded data uses a year-only From (initial load: "2026") and no month
                // has been picked, show that year in the chip. Picking a month replaces it.
                const loadedFrom = currentFilter?.fromMonthYear || "";
                const defaultYear = !fromMonth && /^\d{4}$/.test(loadedFrom) ? loadedFrom : "";
                return (
                  <div className="ucd-month-field">
                    <input
                      className={`ucd-filter-input${defaultYear ? " ucd-month-default" : ""}`}
                      type="month"
                      value={fromMonth}
                      max={toMonth || undefined}      /* same month or earlier than To */
                      onChange={e => handleFromMonthChange(e.target.value)}
                    />
                    {defaultYear && <span className="ucd-month-default-text">{defaultYear}</span>}
                  </div>
                );
              })()}
            </div>
            <ChevronDown className="ucd-fchip-chev" size={18} strokeWidth={2.4} />
          </div>
          <div className="ucd-filter-item ucd-fchip ucd-fchip-month" onClick={focusChipInput}>
            <span className="ucd-fchip-icon"><CalendarDays size={22} strokeWidth={2.2} /></span>
            <div className="ucd-fchip-body">
              <label className="ucd-filter-label">To Month/Year</label>
              <input
                className={`ucd-filter-input${toMonth && !fromMonth ? " ucd-filter-input-warn" : ""}`}
                type="month"
                value={toMonth}
                min={fromMonth || undefined}    /* same month or later than From */
                onFocus={() => { if (!fromMonth) setMonthError(MSG_FROM_FIRST); }}
                onChange={e => handleToMonthChange(e.target.value)}
              />
            </div>
            <ChevronDown className="ucd-fchip-chev" size={18} strokeWidth={2.4} />
          </div>
          <div className="ucd-filter-btns">
            <button className="ucd-btn-apply" onClick={handleApply}>
              <Search size={18} strokeWidth={2.4} /> Apply
            </button>
            {/* Reset → same existing handler as the "Clear" button (back to the default current-year view) */}
            <button className="ucd-btn-reset" onClick={handleClearDrill}>
              <RotateCcw size={17} strokeWidth={2.4} /> Reset
            </button>
          </div>
        </div>
        {monthError && <div className="ucd-filter-error" role="alert">{monthError}</div>}
      </div>
      </div>{/* /ucd-hero */}

      {/* Metric cards */}
      {/* <div className="ucd-metrics">
        {METRICS_CFG.map(({ key, cls, icon, label, hint }) => (
          <div key={key} className={`ucd-metric ${cls}`}>
            <div className="ucd-metric-glow" />
            <div className="ucd-metric-icon">{icon}</div>
            <div className="ucd-metric-lbl">{label}</div>
            <div className="ucd-metric-val">
              {loading ? <span className="ucd-metric-loading">Loading…</span> : metricValues[key]}
            </div>
            <div className="ucd-metric-hint">{hint}</div>
          </div>
        ))}
      </div> */}

      <div className="ucd-metrics">
  {METRICS_CFG.map(({ key, cls, icon, label, hint }) => (
    <div key={key} className={`ucd-metric ${cls}`}>
      <div className="ucd-metric-glow" />

      {/* live liquid background — decorative only, behind the content */}
      <div className="ucd-liquid" aria-hidden="true">
        <span className="ucd-blob ucd-blob-a" />
        <span className="ucd-blob ucd-blob-b" />
        <div className="ucd-wave-bob ucd-wave-back">
          <svg viewBox="0 0 2400 100" preserveAspectRatio="none"><path d={LIQUID_WAVE_PATH} /></svg>
        </div>
        <div className="ucd-wave-bob ucd-wave-front">
          <svg viewBox="0 0 2400 100" preserveAspectRatio="none"><path d={LIQUID_WAVE_PATH} /></svg>
        </div>
      </div>

      {CARD_DOWNLOADS[key] && (
        <button
          type="button"
          className={`ucd-metric-dl${canDownload ? "" : " ucd-metric-dl-blocked"}`}
          onClick={() => {
            if (!canDownload) { alert(MSG_DOWNLOAD_FILTER); return; }   // validation message, no request
            setDownloadingKey(key);
            handleDownloadPTL(CARD_DOWNLOADS[key].type, CARD_DOWNLOADS[key].requesterType);
          }}
          disabled={downloadingPTL}
          aria-disabled={!canDownload}
          title={canDownload ? CARD_DOWNLOADS[key].title : "Select and apply a filter to enable download"}
          aria-label={CARD_DOWNLOADS[key].title}
        >
          {downloadingPTL && downloadingKey === key
            ? <LoaderCircle size={16} strokeWidth={2.4} className="ucd-spin" />
            : <Download size={16} strokeWidth={2.4} />}
        </button>
      )}

      <div className="ucd-metric-content">
        <div className="ucd-metric-icon">{icon}</div>
        {key === "qty" ? (
          /* Repaired Qty card: totalrepairedQty | overallRepairedQty side by side */
          loading
            ? <div className="ucd-metric-val"><span className="ucd-metric-loading">Loading…</span></div>
            : <div className="ucd-qty-split">
                <div className="ucd-qty-col">
                  <span className="ucd-qty-lbl">{label}</span>
                  <span className="ucd-qty-val" title={metricValues.qty}>{metricValues.qty}</span>
                </div>
                <span className="ucd-qty-div" aria-hidden="true" />
                <div className="ucd-qty-col">
                  <span className="ucd-qty-lbl">Overall Repaired Qty</span>
                  <span className="ucd-qty-val" title={metricValues.overallQty}>{metricValues.overallQty}</span>
                </div>
              </div>
        ) : (
          <>
            <div className="ucd-metric-lbl">{label}</div>
            <div className="ucd-metric-val">
              {loading ? <span className="ucd-metric-loading">Loading…</span> : metricValues[key]}
            </div>
          </>
        )}
        <div className="ucd-metric-hint">
          {hint.startsWith("Requester") && <Users size={13} strokeWidth={2.4} className="ucd-metric-hint-ic" />}
          <span>{hint}</span>
        </div>
      </div>
    </div>
  ))}
</div>

      {/* Charts row */}
      <div className="ucd-charts">

        {/* Bar chart */}
        <div className="ucd-card ucd-card-bar">
          <div className="ucd-card-head ucd-card-band">
            <div className="ucd-band-title">
              <ChartColumn size={20} strokeWidth={2.6} aria-hidden="true" />
              <div className="ucd-card-title">{chartTitleFor(chartMode)}</div>
            </div>
            <div className="ucd-bar-controls">
              <div className="ucd-view-select-wrap">
                <select
                  className="ucd-view-select"
                  value={chartMode}
                  onChange={e => {
                    const mode = e.target.value;
                    setChartMode(mode);
                    if (mode === "ALL") setShowQty(true);   // Select All → all three bars
                  }}
                  aria-label="Chart view"
                >
                  {CHART_MODES.map(m => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className={`ucd-qty-toggle${showQty ? " on" : ""}`}
                onClick={() => setShowQty(v => !v)}
                aria-pressed={showQty}
                title={showQty ? "Hide Repaired Qty bars" : "Show Repaired Qty bars"}
              >
                <span className="ucd-qty-dot" />
                REPAIRED QTY
              </button>
              <span className="ucd-pill">{dashboardData.length} months</span>
            </div>
          </div>
          <div className="ucd-card-body">
          <div className="ucd-bar-toprow">
            <div className="ucd-card-sub">Click a bar to drill into that month</div>
            <div className="ucd-bar-legend">
              {[
                { label: "Total Cost (€)",          color: BAR_COLORS.total, on: isTotalVisible(chartMode) },
                { label: "Average Cost / Unit (€)", color: BAR_COLORS.avg,   on: isAvgVisible(chartMode) },
                { label: "Repaired Qty",            color: BAR_COLORS.qty,   on: showQty },
              ].map(l => (
                <span key={l.label} className={`ucd-bar-legend-item${l.on ? "" : " off"}`}>
                  <span className="ucd-bar-legend-swatch" style={{ background: l.color }} />
                  {l.label}
                </span>
              ))}
            </div>
          </div>
          {loading
            ? <div className="ucd-chart-empty">Loading data…</div>
            : dashboardData.length === 0
              ? <div className="ucd-chart-empty">No data available</div>
              : (() => {
                  // months shown per view: 8 desktop → fewer on tablet / mobile; rest via scrollbar
                  const months   = new Set(dashboardData.filter(r => r.monthYear).map(r => r.monthYear)).size || 1;
                  const perView  = visibleMonthsFor(barViewportW);
                  const perMonth = barViewportW > 0 ? (barViewportW - BAR_AXIS_PAD) / perView : 0;
                  const innerW   = months > perView && perMonth > 0
                    ? Math.ceil(BAR_AXIS_PAD + months * perMonth)
                    : null;   // fits → 100%
                  return (
                    <div className={`ucd-bar-frame${innerW ? " is-scrollable" : ""}`}>
                      <div className="ucd-bar-scroll" ref={barScrollRef}>
                        <div className="ucd-canvas-bar" style={innerW ? { width: innerW } : undefined}>
                          <canvas ref={barRef} style={{ cursor: "pointer" }} />
                        </div>
                      </div>
                      {/* fixed Y-axes — painted by the stickyAxes chart plugin, never scroll */}
                      <canvas ref={axisLeftRef}  className="ucd-axis-fixed ucd-axis-left"  aria-hidden="true" />
                      <canvas ref={axisRightRef} className="ucd-axis-fixed ucd-axis-right" aria-hidden="true" />
                    </div>
                  );
                })()
          }
          </div>
        </div>

        {/* Pie chart */}
        {/* Same values as before (pieLegendData), shown as a funnel + legend.
            The pie canvas is no longer rendered; buildPieChart skips itself when pieRef is empty. */}
        <div className="ucd-card ucd-card-pie">
          <div className="ucd-card-head ucd-card-band">
            <div className="ucd-band-title">
              <ChartPie size={20} strokeWidth={2.6} aria-hidden="true" />
              <div className="ucd-card-title">{drillMonth || "Cost Breakdown"}</div>
            </div>
            <span className="ucd-band-note">DTL · PTL · Total · Avg</span>
          </div>
          <div className="ucd-card-body ucd-bd-body">
            {(() => {
              const vals = pieLegendData
                ? [pieLegendData.dtl, pieLegendData.ptl, pieLegendData.total, pieLegendData.avg]
                : [];
              // Colour stays bound to its category. "Total cost" is always the top segment;
              // the remaining categories follow highest value first.
              // Funnel and legend both render from this one ordered list so they stay in sync.
              const rows = PIE_LABELS.map((l, i) => ({ k: l, v: vals[i], color: PIE_COLORS[i] }));
              const TOTAL_KEY = PIE_LABELS[2];
              rows.sort((a, b) => {
                if (a.k === TOTAL_KEY) return -1;
                if (b.k === TOTAL_KEY) return 1;
                return pieLegendData ? (Number(b.v) || 0) - (Number(a.v) || 0) : 0;
              });
              return (
                <>
                  {pieLegendData
                    ? <Funnel items={rows.map(r => ({
                        key: r.k, color: r.color, text: fmtFull(r.v), title: `${r.k}: ${fmtFull(r.v)}`,
                      }))} />
                    : <div className="ucd-chart-empty">—</div>}
                  <div className="ucd-bd-legend">
                    {rows.map(r => (
                      <div key={r.k} className="ucd-bd-legend-row">
                        <span className="ucd-legend-dot" style={{ background: r.color }} />
                        <div className="ucd-bd-legend-text">
                          <span className="ucd-bd-legend-label">{r.k}</span>
                          <span className="ucd-bd-legend-val">{pieLegendData ? fmtFull(r.v) : "—"}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>

        {/* Requester breakdown — same values / % as before (donutLegendData), shown as a funnel + legend.
            The donut canvas is no longer rendered; buildDonutChart skips itself when donutRef is empty. */}
        <div className="ucd-card ucd-card-donut">
          <div className="ucd-card-head ucd-card-band">
            <div className="ucd-band-title">
              <Users size={20} strokeWidth={2.6} aria-hidden="true" />
              <div className="ucd-card-title">Consumption Contribution</div>
            </div>
            <span className="ucd-band-note">{drillMonth || "All months"}</span>
          </div>
          <div className="ucd-card-body">
            {(() => {
                  // Display only: the four requester categories are always listed. API keys are
                  // matched case/spacing-insensitively; a category missing from the response is
                  // appended with 0 (→ €0.00 / 0.0%). donutLegendData and its total are untouched.
                  const normKey = key => String(key ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
                  const entries = Object.entries(donutLegendData).map(([key, v]) => {
                    const cat = REQUESTER_CATEGORIES.find(c => c.ids.includes(normKey(key)));
                    return [key, cat ? cat.label : key, v];
                  });
                  REQUESTER_CATEGORIES.forEach(c => {
                    if (!entries.some(([key]) => c.ids.includes(normKey(key))))
                      entries.push([c.ids[0], c.label, 0]);
                  });
                  const rows = entries.map(([id, k, v], i) => ({
                    id, k, v,
                    pct: donutLegendTotal > 0 ? ((v / donutLegendTotal) * 100) : 0,
                    color: DONUT_COLORS[i % DONUT_COLORS.length],
                  }))
                  // Highest value at the top; colour travels with its category, so the
                  // funnel and legend (both mapped from `rows`) stay synchronized.
                  .sort((a, b) => (Number(b.v) || 0) - (Number(a.v) || 0));
                  return (
                    <div className="ucd-bd-body">
                      <Funnel items={rows.map(r => ({
                        key: r.id, color: r.color, text: `${r.pct.toFixed(1)}%`,
                        title: `${r.k}: ${fmtFull(r.v)} (${r.pct.toFixed(1)}%)`,
                      }))} />
                      <div className="ucd-bd-legend">
                        {rows.map(r => (
                          <div key={r.id} className="ucd-bd-legend-row" title={`${r.k}: ${fmtFull(r.v)}`}>
                            <span className="ucd-legend-dot" style={{ background: r.color }} />
                            <div className="ucd-bd-legend-text">
                              <span className="ucd-bd-legend-label">{r.k}</span>
                              <span className="ucd-bd-legend-val">{fmtFull(r.v)}</span>
                            </div>
                            <span className="ucd-bd-legend-pct">{r.pct.toFixed(1)}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()
            }
            <div className="ucd-bd-foot">
              <span>Total Cost</span>
              <strong>{pieLegendData ? fmtFull(pieLegendData.total) : fmtFull(totalCost)}</strong>
            </div>
          </div>
        </div>

        {/* Product-wise Cost & Repair Analysis (fetchProductWiseAverageValueMMPUnitconsumptionDashboard) */}
        <div className="ucd-card ucd-card-avgprod">
          <div className="ucd-card-head ucd-card-band">
            <div className="ucd-band-title">
              <ChartColumn size={20} strokeWidth={2.6} aria-hidden="true" />
              <div className="ucd-card-title">{prodChartTitleFor(prodMode)}</div>
            </div>
            <div className="ucd-bar-controls">
              <div className="ucd-view-select-wrap">
                <select
                  className="ucd-view-select"
                  value={prodMode}
                  onChange={e => {
                    const mode = e.target.value;
                    setProdMode(mode);
                    if (mode === "ALL") setProdShowQty(true);   // Select All → all three bars
                  }}
                  aria-label="Product chart view"
                >
                  {CHART_MODES.map(m => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className={`ucd-qty-toggle${prodShowQty ? " on" : ""}`}
                onClick={() => setProdShowQty(v => !v)}
                aria-pressed={prodShowQty}
                title={prodShowQty ? "Hide Repaired Qty bars" : "Show Repaired Qty bars"}
              >
                <span className="ucd-qty-dot" />
                REPAIRED QTY
              </button>
              <span className="ucd-pill">{avgRows.length} products</span>
            </div>
          </div>
          <div className="ucd-card-body">
            <div className="ucd-bar-toprow">
              <div className="ucd-card-sub">Cost and repaired quantity per product for the selected filters</div>
              <div className="ucd-bar-legend">
                {[
                  { label: "Total Cost (€)",          color: BAR_COLORS.total, on: isTotalVisible(prodMode) },
                  { label: "Average Cost / Unit (€)", color: BAR_COLORS.avg,   on: isAvgVisible(prodMode) },
                  { label: "Total Repaired Qty",      color: BAR_COLORS.qty,   on: prodShowQty },
                ].map(l => (
                  <span key={l.label} className={`ucd-bar-legend-item${l.on ? "" : " off"}`}>
                    <span className="ucd-bar-legend-swatch" style={{ background: l.color }} />
                    {l.label}
                  </span>
                ))}
              </div>
            </div>
            {productAveragesLoading
              ? <div className="ucd-chart-empty">Loading data…</div>
              : avgRows.length === 0
                ? <div className="ucd-chart-empty">
                    {productAveragesRequested ? "No data available" : "Apply filters to view product-wise cost & repair analysis"}
                  </div>
                : (() => {
                    // up to 12 products per view (fewer on tablet / mobile); the rest via the scrollbar
                    const perView = productsVisibleFor(avgViewportW);
                    const perBar  = avgViewportW > 0 ? (avgViewportW - AVG_AXIS_PAD) / perView : 0;
                    const innerW  = avgRows.length > perView && perBar > 0
                      ? Math.ceil(AVG_AXIS_PAD + avgRows.length * perBar)
                      : null;   // fits → 100%
                    return (
                      <div className={`ucd-bar-frame${innerW ? " is-scrollable" : ""}`}>
                        <div className="ucd-bar-scroll" ref={avgScrollRef}>
                          <div className="ucd-canvas-bar" style={innerW ? { width: innerW } : undefined}>
                            <canvas ref={avgChartRef} />
                          </div>
                        </div>
                        <canvas ref={avgAxisLeftRef}  className="ucd-axis-fixed ucd-axis-left"  aria-hidden="true" />
                        <canvas ref={avgAxisRightRef} className="ucd-axis-fixed ucd-axis-right" aria-hidden="true" />
                      </div>
                    );
                  })()
            }
          </div>
        </div>

      </div>

      {/* Product-wise Total Value (fetchUnitComponentReportSeprateProductMMPDashboard) */}
      {ENABLE_PRODUCT_TOTALS_REPORT && (
      <div className="ucd-card ucd-card-ptv">
        <div className="ucd-card-head">
          <div>
            <div className="ucd-card-title">Product-wise Total Value</div>
            <div className="ucd-card-sub">SUM(Value) by product name for the selected filters</div>
          </div>
          <span className="ucd-pill">{productTotals.length} products</span>
        </div>
        {productTotalsLoading
          ? <div className="ucd-chart-empty">Loading data…</div>
          : productTotals.length === 0
            ? <div className="ucd-chart-empty">No data available</div>
            : <div className="ucd-ptv-scroll">
                <table className="ucd-ptv-table">
                  <thead>
                    <tr><th>#</th><th>Product Name</th><th className="num">Total Value (€)</th></tr>
                  </thead>
                  <tbody>
                    {productTotals.map((r, i) => (
                      <tr key={`${r.productName}-${i}`}>
                        <td>{i + 1}</td>
                        <td>{r.productName || "—"}</td>
                        <td className="num">{fmtFull(r.totalValue || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td />
                      <td>Total</td>
                      <td className="num">
                        {fmtFull(productTotals.reduce((s, r) => s + (Number(r.totalValue) || 0), 0))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
        }
      </div>
      )}
    </div>
  );
};

export default UnitCom_CostDashboard;
