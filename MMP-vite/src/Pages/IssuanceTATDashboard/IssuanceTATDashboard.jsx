import React, { useState, useEffect } from 'react';
import IssuanceTATDashTexrFiled from "../../components/IssuanceTATDashTexrFiled/IssuanceTATDashTexrFiled";
import { getIssuanceTATDashboard } from '../../Services/Services_09';
import { getProductAndPartcode } from '../../Services/Services';
import {
  Chart as ChartJS, BarElement, CategoryScale, LinearScale,
  Tooltip, Legend, ArcElement
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import ChartDataLabels from 'chartjs-plugin-datalabels';

ChartJS.register(BarElement, ArcElement, CategoryScale, LinearScale, Tooltip, Legend, ChartDataLabels);

// ---- UI only: Nokia redesign (icons, logo, page styles, chart colours) ----
import {
  Layers, CalendarDays, Calendar, Box, ChevronDown, RotateCcw, Tag,
  UsersRound, FileCheck, Clock
} from 'lucide-react';
import nokiaLogo from '../../assets/Nokia-Logo.png';
import './IssuanceTATDashboard.css';

/* ─── palette (Nokia) ─────────────────────────────────────── */
const C = {
  a1: '#7B2FE0', a1Light: 'rgba(123,47,224,0.12)', a1Glow: 'rgba(123,47,224,0.45)',
  a2: '#1565E8', a2Light: 'rgba(21,101,232,0.12)', a2Glow: 'rgba(21,101,232,0.45)',
  st: '#06B6D4', stLight: 'rgba(6,182,212,0.12)',  stGlow: 'rgba(6,182,212,0.45)',
  oa: '#0B3FC4', oaLight: 'rgba(11,63,196,0.12)',  oaGlow: 'rgba(11,63,196,0.45)',
  bg: '#EAF0FB',
  card: '#FFFFFF',
  border: '#E2E8F5',
  text: '#0B1A4A',
  muted: '#475569',
};

/* bar gradients per card: [left / dark, right / light] */
const GRAD = {
  a1: ['#7B2FE0', '#A65CF5'],
  a2: ['#1565E8', '#3A93FF'],
  st: ['#06B6D4', '#3FDDF0'],
  oa: ['#0A3AB8', '#1D5BE6'],
};

// horizontal (left → right) gradient for the bars
const hGradient = ([dark, light]) => (context) => {
  const { ctx, chartArea } = context.chart;
  if (!chartArea) return dark;
  const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
  g.addColorStop(0, dark);
  g.addColorStop(1, light);
  return g;
};

/* ─── axis / value label sizing (UI only) ──────────────────────
   Product-group names are always shown in full. The y-axis width is set to the
   widest name actually drawn; a name wider than AXIS_LABEL_SHARE of the chart
   is wrapped onto two lines (at a space / "-" / "/" / "_"), so on narrow cards
   long names wrap instead of being clipped or squeezing the bars. */
const AXIS_FONT       = { size: 12, weight: '500', family: "'Segoe UI', sans-serif" };
const AXIS_FONT_CSS   = "500 12px 'Segoe UI', sans-serif";
const VALUE_FONT_CSS  = "600 12px 'Segoe UI', sans-serif";
const AXIS_TICK_PAD   = 8;     // gap between the name and its bar
const AXIS_LABEL_SHARE = 0.38; // max share of the chart width for one line of a name

let measureCtx = null;
const textWidth = (text, font) => {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(String(text ?? '')).width;
};

// one line if it fits, otherwise the most balanced two-line split
const wrapAxisLabel = (label, maxWidth) => {
  const text = String(label ?? '');
  if (textWidth(text, AXIS_FONT_CSS) <= maxWidth) return text;
  const parts = text.split(/(?<=[\s/_-])/).filter(Boolean);
  if (parts.length < 2) return text;            // one word: shown whole, the axis widens to fit
  let best = text;
  let bestWidth = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const l1 = parts.slice(0, i).join('').trim();
    const l2 = parts.slice(i).join('').trim();
    const w  = Math.max(textWidth(l1, AXIS_FONT_CSS), textWidth(l2, AXIS_FONT_CSS));
    if (w < bestWidth) { bestWidth = w; best = [l1, l2]; }
  }
  return best;
};

/* ─── chart option factory ─────────────────────────────────── */
const makeOptions = (color, sortedData, tatKey, onClickFn, chartData) => {
  // room on the right of the bars for the "usage | HH:mm:ss" value labels (measured, not estimated)
  const valueLabelWidth = sortedData.reduce(
    (m, item) => Math.max(m, textWidth(`${item.componentUsage}  |  ${item[tatKey]}`, VALUE_FONT_CSS)), 0
  );

  return {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    onClick: (evt, els) => onClickFn(evt, els, chartData),
    animation: { duration: 600, easing: 'easeOutQuart' },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0B1A4A',
        titleColor: '#FFFFFF',
        bodyColor: '#DCE4F2',
        borderColor: color,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        titleFont: { weight: '700', size: 12 },
        bodyFont: { weight: '600', size: 12 },
        callbacks: { label: ctx => ` ${sortedData[ctx.dataIndex][tatKey]}` },
      },
      datalabels: {
        color: '#0B1A4A',
        display: true,
        anchor: 'end', align: 'end', offset: 6,
        font: { size: 12, weight: '600', family: "'Segoe UI', sans-serif" },
        formatter: (_, ctx) => {
          const item = sortedData[ctx.dataIndex];
          return `${item.componentUsage}  |  ${item[tatKey]}`;
        },
        clip: false,
      },
    },
    scales: {
      x: { display: false, grid: { display: false } },
      y: {
        grid: { display: false, drawTicks: false },
        border: { display: false },
        // axis width = widest name line actually drawn (Chart.js would otherwise cap it
        // at half the plot width and clip long names on the left)
        afterFit: (scale) => {
          const widest = scale.ticks.reduce((m, t) => {
            const lines = Array.isArray(t.label) ? t.label : [t.label];
            return Math.max(m, ...lines.map(l => textWidth(l, AXIS_FONT_CSS)));
          }, 0);
          scale.width = Math.ceil(widest) + AXIS_TICK_PAD + 4;
        },
        ticks: {
          color: '#1E293B',
          font: AXIS_FONT,
          padding: AXIS_TICK_PAD,
          autoSkip: false,             // every product group keeps its name
          callback: function (value) {
            return wrapAxisLabel(this.getLabelForValue(value), this.chart.width * AXIS_LABEL_SHARE);
          },
        },
      },
    },
    layout: { padding: { top: 4, bottom: 4, left: 2, right: Math.ceil(valueLabelWidth) + 6 + 10 } },
  };
};

/* ─── single chart card component ─────────────────────────── */
const TATCard = ({ title, tone, accent, icon, sorted, tatKey, chartData, onBarClick }) => {
  const options = makeOptions(accent, sorted, tatKey, onBarClick, chartData);
  const barH    = Math.max(sorted.length * 40, 160);

  // presentation only: same labels / values, Nokia gradient bars with a fixed bar height
  const styledData = {
    ...chartData,
    datasets: chartData.datasets.map(ds => ({
      ...ds,
      backgroundColor: hGradient(GRAD[tone]),
      hoverBackgroundColor: GRAD[tone][0],
      borderRadius: 5,
      barThickness: 20,
      maxBarThickness: 20,
    })),
  };

  return (
    <section className={`itd-card itd-card-${tone}`}>
      <header className="itd-card-head">
        <span className="itd-card-icon" aria-hidden="true">{icon}</span>
        <div className="itd-card-titles">
          <h2 className="itd-card-title">{title}</h2>
          <p className="itd-card-sub">{sorted.length} Product Groups</p>
        </div>
      </header>

      {/* scrollable bar chart */}
      <div className="itd-scroll">
        <div className="itd-chart" style={{ height: barH }}>
          <Bar data={styledData} options={options} />
        </div>
      </div>
    </section>
  );
};

// filter chip: icon · (existing dropdown component) · chevron.
// allText is shown under the label while the dropdown has no selection.
const ItdFilterChip = ({ icon: Icon, allText, children }) => (
  <div className="itd-fchip" style={{ '--itd-all': JSON.stringify(String(allText || 'All')) }}>
    <span className="itd-fchip-icon"><Icon size={20} strokeWidth={2.2} /></span>
    {children}
    <ChevronDown className="itd-fchip-chev" size={17} strokeWidth={2.4} />
  </div>
);

/* ─── main component ────────────────────────────────────────── */
const IssuanceTATDashboard = () => {
  const [productDetail,        setProductDetail]        = useState([]);
  const [recevingReportDetail, setRecevingReportDetail] = useState([]);
  const [loading,              setLoading]              = useState(false);
  const [resetKey,             setResetKey]             = useState(0);
  const [clearButton,          setClearButton]          = useState(false);
  const [formData, setFormData] = useState({ productgroup:'', startDate:'', endDate:'' });

  const tatToSeconds = (tat) => {
    if (!tat) return 0;
    const p = tat.split(':').map(Number);
    return p[0]*3600 + p[1]*60 + (p[2]||0);
  };

  const fetchFilterResultWith = (payload) => {
    setLoading(true);
    getIssuanceTATDashboard(payload)
      .then(res => {
        const raw = res.data || [];
        setRecevingReportDetail(raw);
      })
      .catch(err => console.error('API Error:', err))
      .finally(() => setLoading(false));
  };

  const fetchPartAndProduct = () => {
    getProductAndPartcode()
      .then(res => setProductDetail(res.data?.ProductDetail || []))
      .catch(err => console.error(err));
  };

  useEffect(() => {
    fetchPartAndProduct();
    const today = new Date();
    const start = `${today.getFullYear()}-01-01`;
    const end   = today.toISOString().split('T')[0];
    const def   = { productgroup:'', startDate:start, endDate:end };
    setFormData(def);
    fetchFilterResultWith(def);
  }, []);

  const handleBarClick = (evt, elements, chartData) => {
    if (!elements.length) return;
    setClearButton(true);
    const label   = chartData.labels[elements[0].index];
    const payload = { ...formData, productgroup: label };
    setFormData(payload);
    fetchFilterResultWith(payload);
  };

  const formClear = () => {
    const today = new Date();
    const start = `${today.getFullYear()}-01-01`;
    const end   = today.toISOString().split('T')[0];
    const def   = { productgroup:'', startDate:start, endDate:end };
    setFormData(def);
    setResetKey(p => p+1);
    setClearButton(false);
    setProductFamily('');   
    fetchFilterResultWith(def);
  };

  /* sorted datasets */
  const sorted1     = [...recevingReportDetail].sort((a,b) => tatToSeconds(b.approver_1_TAT) - tatToSeconds(a.approver_1_TAT));
  const sorted2     = [...recevingReportDetail].sort((a,b) => tatToSeconds(b.approver_2_TAT) - tatToSeconds(a.approver_2_TAT));
  const sortedStore = [...recevingReportDetail].sort((a,b) => tatToSeconds(b.storeTAT)       - tatToSeconds(a.storeTAT));
  const sortedOA    = [...recevingReportDetail].sort((a,b) => tatToSeconds(b.overallTAT)     - tatToSeconds(a.overallTAT));

  const mkData = (sorted, tatKey, color) => ({
    labels: sorted.map(p => p.productgroup),
    datasets: [{
      label: tatKey,
      data: sorted.map(p => tatToSeconds(p[tatKey])),
      backgroundColor: color,
      borderRadius: 4,
      borderSkipped: false,
      barPercentage: 0.65,
      categoryPercentage: 0.8,
    }],
  });

  const data1     = mkData(sorted1,     'approver_1_TAT', C.a1);
  const data2     = mkData(sorted2,     'approver_2_TAT', C.a2);
  const dataStore = mkData(sortedStore, 'storeTAT',       C.st);
  const dataOA    = mkData(sortedOA,    'overallTAT',     C.oa);
const [productFamily, setProductFamily] = useState('');
  return (
    <div className="itd-wrap">

      {/* ---------- Header: Nokia logo · divider · icon · title / subtitle · date ---------- */}
      <div className="itd-topbar">
        <div className="itd-brand">
          <div className="itd-brand-logo-wrap">
            <img className="itd-brand-logo" src={nokiaLogo} alt="Nokia" />
          </div>
          <span className="itd-brand-divider" aria-hidden="true" />
          <span className="itd-brand-icon" aria-hidden="true">
            <Layers size={26} strokeWidth={2.2} />
          </span>
          <div className="itd-brand-text">
            <h1 className="itd-page-title">Issuance TAT Dashboard</h1>
            <p className="itd-page-sub">Turnaround Time Performance &amp; Insights</p>
          </div>
        </div>
        <div className="itd-top-right">
          <span className={`itd-status${loading ? ' is-loading' : ''}`}>
            <i aria-hidden="true" />
            {loading ? 'Loading…' : `${recevingReportDetail.length} product groups • live`}
          </span>
          <span className="itd-date-pill">
            <CalendarDays size={18} strokeWidth={2.2} />
            {new Date().toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}
          </span>
        </div>
      </div>

      {/* ---------- Filter bar (existing filters + handlers, restyled as chips) ---------- */}
      <div className="itd-filter-bar" key={resetKey}>

        <ItdFilterChip icon={Box} allText={formData.productgroup || 'All Product Groups'}>
          <IssuanceTATDashTexrFiled
            label="Product Group"
            options={[...new Set(productDetail.map(item => item[1]))]}
            onChange={(v) => {
              const u = { ...formData, productgroup: v };
              setFormData(u);
              fetchFilterResultWith(u);
              setClearButton(true);

              const match = productDetail.find(item => item[1] === v);
              setProductFamily(match ? match[2] : '');
            }}
          />
        </ItdFilterChip>

        {/* Start Date */}
        <div className="itd-fchip itd-fchip-date">
          <span className="itd-fchip-icon"><Calendar size={20} strokeWidth={2.2} /></span>
          <div className="itd-fchip-body">
            <label className="itd-fchip-label">Start Date</label>
            <input type="date" className="itd-date-input" value={formData.startDate} max={formData.endDate || ''}
              onChange={e => { const u={...formData,startDate:e.target.value}; setFormData(u); fetchFilterResultWith(u); setClearButton(true); }}
            />
          </div>
          <ChevronDown className="itd-fchip-chev" size={17} strokeWidth={2.4} />
        </div>

        {/* End Date */}
        <div className="itd-fchip itd-fchip-date">
          <span className="itd-fchip-icon"><Calendar size={20} strokeWidth={2.2} /></span>
          <div className="itd-fchip-body">
            <label className="itd-fchip-label">End Date</label>
            <input type="date" className="itd-date-input" value={formData.endDate} min={formData.startDate || ''}
              onChange={e => { const u={...formData,endDate:e.target.value}; setFormData(u); fetchFilterResultWith(u); setClearButton(true); }}
            />
          </div>
          <ChevronDown className="itd-fchip-chev" size={17} strokeWidth={2.4} />
        </div>

        <div className="itd-filter-btns">
          {/* filters apply automatically on change; Reset → existing formClear handler (previously the "Clear" button) */}
          <button type="button" className={`itd-btn-reset${clearButton ? ' is-active' : ''}`} onClick={formClear}>
            <RotateCcw size={17} strokeWidth={2.4} /> Reset
          </button>
        </div>

        {productFamily && (
          <span className="itd-family" title={productFamily}>
            <Tag size={13} strokeWidth={2.4} />
            <span>{productFamily}</span>
          </span>
        )}
      </div>

      {/* ---------- 4 TAT chart cards ---------- */}
      <div className="itd-grid">

        <TATCard
          title="Approver 1 TAT"
          tone="a1"
          accent={C.a1}
          icon={<UsersRound size={24} strokeWidth={2.1} />}
          sorted={sorted1}
          tatKey="approver_1_TAT"
          chartData={data1}
          onBarClick={handleBarClick}
        />

        <TATCard
          title="Approver 2 TAT"
          tone="a2"
          accent={C.a2}
          icon={<FileCheck size={24} strokeWidth={2.1} />}
          sorted={sorted2}
          tatKey="approver_2_TAT"
          chartData={data2}
          onBarClick={handleBarClick}
        />

        <TATCard
          title="Store TAT"
          tone="st"
          accent={C.st}
          icon={<Box size={24} strokeWidth={2.1} />}
          sorted={sortedStore}
          tatKey="storeTAT"
          chartData={dataStore}
          onBarClick={handleBarClick}
        />

        <TATCard
          title="Overall TAT"
          tone="oa"
          accent={C.oa}
          icon={<Clock size={24} strokeWidth={2.1} />}
          sorted={sortedOA}
          tatKey="overallTAT"
          chartData={dataOA}
          onBarClick={handleBarClick}
        />

      </div>
    </div>
  );
};

export default IssuanceTATDashboard;
