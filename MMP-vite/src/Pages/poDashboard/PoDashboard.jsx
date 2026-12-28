import React, { useState, useEffect, useCallback, useId } from 'react';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList,
} from 'recharts';
import { fetchMaterialTypeVendor, fetchPoReportDetail } from '../../Services/Services_09';

// ---- UI only: Nokia redesign (icons, logo, page styles, chart colours) ----
import {
  ShoppingCart, CalendarDays, Calendar, Layers, ChevronDown, Search, RotateCcw,
  Cpu, UsersRound, CircleCheck, Wrench, Boxes, Globe, ChartColumn, ChartPie, Maximize, X,
} from 'lucide-react';
import nokiaLogo from '../../assets/Nokia-Logo.png';
import './PoDashboard.css';

const fmtEuro  = (v) => `€${(Number(v||0)/1000).toFixed(1)}K`;
const fmtShort = (v) => { const n=Number(v||0)/1000; return n>=1000?`€${(n/1000).toFixed(1)}M`:`€${n.toFixed(1)}K`; };
const fmtNum   = (v) => Number(v||0).toLocaleString('en-IN');


// Add near your other formatters at the top
const fmtFull = (v) => `€${Number(v||0).toLocaleString('en-IN', { minimumFractionDigits:2, maximumFractionDigits:2 })}`;
const fmtFullNum = (v) => Number(v||0).toLocaleString('en-IN');


const P1 = ['#6366F1','#F59E0B','#10B981','#f71111','#3B82F6','#8B5CF6','#EC4899','#14B8A6','#F97316','#84CC16'];
const P2 = ['#06B6D4','#F43F5E','#A855F7','#22C55E','#f7c01c','#3B82F6','#F97316','#64748B','#E11D48','#7C3AED'];

/* Nokia chart palettes (UI only) */
const NK_BAR   = ['#1565E8','#22C3EE','#8CD62C','#D6339B','#9B5CF0','#1E6FF2','#3FD0F2','#19C37D','#A066F2','#B9A2F7'];
const NK_QTY   = ['#0B44C8','#22C3EE','#C084FC','#D6339B','#9B5CF0','#1565E8','#3FD0F2','#19C37D','#8CD62C','#E3489E'];
const NK_SHARE = ['#1FB5E6','#9B5CF0','#19B36B','#8CD62C','#F59E0B','#5B6CE8','#E0338E','#F08A8A','#0B44C8','#8A94A6'];

const RADIAN = Math.PI / 180;

/* arrow label */
const ArrowLabel = ({ cx, cy, midAngle, outerRadius, percent, value, fmtFn }) => {
  if (percent < 0.03) return null;
  const GAP = 12;
  const sin = Math.sin(-midAngle * RADIAN);
  const cos = Math.cos(-midAngle * RADIAN);
  const sx = cx + (outerRadius + 2) * cos;
  const sy = cy + (outerRadius + 2) * sin;
  const ex = cx + (outerRadius + GAP) * cos;
  const ey = cy + (outerRadius + GAP) * sin;
  const textX = ex + (cos >= 0 ? 4 : -4);
  return (
    <g>
      <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="#94A3B8" strokeWidth={1}/>
      <text x={textX} y={ey} textAnchor={cos>=0?'start':'end'} dominantBaseline="central"
        style={{ fontSize:11, fill:'#0B1A4A', fontWeight:700, fontFamily:'Segoe UI, sans-serif' }}>
        {fmtFn ? fmtFn(value) : fmtNum(value)}
      </text>
    </g>
  );
};

const Tip = ({ active, payload }) => {
  if (!active||!payload?.length) return null;
  const d = payload[0];
  return (
    <div className="pod-tip">
      <p className="pod-tip-name">{d.name}</p>
      <p className="pod-tip-val">{d.payload?.tipVal}</p>
    </div>
  );
};

// const Card = ({ title, accent, children }) => (
//   <div style={{ background:'#fff', borderRadius:10, overflow:'hidden', border:'1px solid #E8EDF5', boxShadow:'0 2px 8px rgba(0,0,0,0.07)', display:'flex', flexDirection:'column' }}>
//     <div style={{ height:3, background:accent, flexShrink:0 }}/>
//     <p style={{ margin:'8px 12px 0', fontSize:15, fontWeight:600, color:'#0c3b87', fontFamily:'Segoe UI, sans-serif', flexShrink:0 }}>{title}</p>
//     <div style={{ flex:1, minHeight:0 }}>{children}</div>
//   </div>
// );

// const Card = ({ title, accent, children, onExpand }) => (
//   <div style={{ background:'#fff', borderRadius:10, overflow:'hidden', border:'1px solid #E8EDF5', boxShadow:'0 2px 8px rgba(0,0,0,0.07)', display:'flex', flexDirection:'column', position:'relative' }}>
//     <div style={{ height:3, background:accent, flexShrink:0 }}/>
//     <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', margin:'8px 12px 0', flexShrink:0 }}>
//       <p style={{ margin:0, fontSize:15, fontWeight:600, color:'#0c3b87', fontFamily:'Segoe UI, sans-serif' }}>{title}</p>
//       {onExpand && (
//         <button
//           onClick={onExpand}
//           style={{
//             fontSize:10, fontWeight:700, color:'#fff', background:'#3B82F6',
//             border:'none', borderRadius:6, padding:'4px 10px', cursor:'pointer',
//             fontFamily:'Segoe UI, sans-serif', whiteSpace:'nowrap'
//           }}
//         >
//           View
//         </button>
//       )}
//     </div>
//     <div style={{ flex:1, minHeight:0 }}>{children}</div>
//   </div>
// );

/* chart card — Nokia blue → purple header band, icon, title and the existing View button */
const Card = ({ title, icon: Icon, children, onExpand }) => (
  <section className="pod-card">
    <header className="pod-card-band">
      {Icon && <Icon size={22} strokeWidth={2.2} aria-hidden="true"/>}
      <h2 className="pod-card-title" title={title}>{title}</h2>
      {onExpand && (
        <button type="button" className="pod-view-btn" onClick={onExpand}>
          <Maximize size={14} strokeWidth={2.4} aria-hidden="true"/> View
        </button>
      )}
    </header>
    <div className="pod-card-body">{children}</div>
  </section>
);

const ChartModal = ({ title, icon: Icon, onClose, children }) => (
  <div className="pod-modal-backdrop" onClick={onClose}>
    <div className="pod-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e)=>e.stopPropagation()}>
      <header className="pod-card-band">
        {Icon && <Icon size={24} strokeWidth={2.2} aria-hidden="true"/>}
        <h2 className="pod-card-title">{title}</h2>
        <button type="button" className="pod-modal-close" onClick={onClose}>
          <X size={15} strokeWidth={2.6} aria-hidden="true"/> Close
        </button>
      </header>
      <div className="pod-modal-body">
        {children}
      </div>
    </div>
  </div>
);

/* PIE CHART — fills entire card area, no wasted space */
// const PieComp = ({ data, palette, valKey, nameKey, fmtFn }) => {
//   const mapped = data.map(d=>({
//     name: d[nameKey]||'?',
//     value: Number(d[valKey]||0),
//     tipVal: fmtFn ? fmtFn(d[valKey]) : fmtNum(d[valKey]),
//   })).filter(d=>d.value>0);
// memo: a chart re-renders (and re-animates) only when its own props change — not on filter selection
const PieComp = React.memo(function PieComp({ data, palette, valKey, nameKey, fmtFn, tipFmtFn, centerValue, legendTitle, legendValueTitle }) {
  const mapped = data.map(d=>({
    name: d[nameKey]||'?',
    value: Number(d[valKey]||0),
    tipVal: tipFmtFn ? tipFmtFn(d[valKey]) : fmtFn ? fmtFn(d[valKey]) : fmtFullNum(d[valKey]), // ← use tipFmtFn
  })).filter(d=>d.value>0);

  // presentation only: doughnut with the total in the centre, values around it and a
  // legend on the right (name list, or a name / value table when legendTitle is given)
  return (
    <div className="pod-donut">
      <div className="pod-donut-chart">
        {centerValue != null && (
          <div className="pod-donut-center" aria-hidden="true">
            <span>Total</span>
            <strong>{centerValue}</strong>
          </div>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top:16, right:56, bottom:16, left:56 }}>
            <Pie
              data={mapped} dataKey="value" nameKey="name"
              cx="50%" cy="50%"
              innerRadius="62%" outerRadius="94%"
              startAngle={90} endAngle={-270}
              stroke="#fff" strokeWidth={2}
              label={(props)=><ArrowLabel {...props} fmtFn={fmtFn}/>}
              labelLine={false}
            >
              {mapped.map((_,i)=><Cell key={i} fill={palette[i%palette.length]}/>)}
            </Pie>
            <Tooltip content={<Tip/>}/>
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className={`pod-legend${legendTitle ? '' : ' pod-legend-plain'}`}>
        {legendTitle && (
          <div className="pod-legend-head">
            <span>{legendTitle}</span>
            <span>{legendValueTitle}</span>
          </div>
        )}
        <div className="pod-legend-box">
          {mapped.map((d,i)=>(
            <div className="pod-legend-row" key={i} title={`${d.name} — ${d.tipVal}`}>
              <i style={{ background: palette[i%palette.length] }}/>
              <span className="pod-legend-name">{d.name}</span>
              {legendTitle && <span className="pod-legend-val">{fmtFn ? fmtFn(d.value) : fmtNum(d.value)}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

/* HBAR */
// const HBar = ({ data, palette, valKey, nameKey, fmtFn }) => {
//   const mapped = [...data]
//     .sort((a,b)=>Number(b[valKey]||0)-Number(a[valKey]||0))
//     .map((d,i)=>({
//       name:(d[nameKey]||'').slice(0,20),
//       value:Number(d[valKey]||0),
//       tipVal:fmtFn?fmtFn(d[valKey]):fmtNum(d[valKey]),
//       fill:palette[i%palette.length],
//     }));

// memo: a chart re-renders (and re-animates) only when its own props change — not on filter selection
const HBar = React.memo(function HBar({ data, palette, valKey, nameKey, fmtFn, tipFmtFn }) {
  const mapped = [...data]
    .sort((a,b)=>Number(b[valKey]||0)-Number(a[valKey]||0))
    .map((d,i)=>({
      name:(d[nameKey]||'').slice(0,20),
      value:Number(d[valKey]||0),
      tipVal: tipFmtFn ? tipFmtFn(d[valKey]) : fmtFn ? fmtFn(d[valKey]) : fmtFullNum(d[valKey]), // ← use tipFmtFn
      fill:palette[i%palette.length],
    }));

  // presentation only: unique gradient ids per chart instance, axis wide enough for the longest partcode
  const gid = `podbar${useId().replace(/[^a-zA-Z0-9]/g,'')}`;
  const yAxisW = Math.min(170, Math.max(72, ...mapped.map(d=>Math.ceil(String(d.name).length*7)))) + 10;

  return (
    <div className="pod-bar-box">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={mapped} layout="vertical" margin={{ left:2, right:58, top:2, bottom:0 }} barCategoryGap="24%">
          <defs>
            {mapped.map((d,i)=>(
              <linearGradient key={i} id={`${gid}-${i}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={d.fill}/>
                <stop offset="100%" stopColor={d.fill} stopOpacity={0.82}/>
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid strokeDasharray="3 4" stroke="#E3E9F4" horizontal={false}/>
          <XAxis type="number" height={20} tick={{ fill:'#0B1A4A', fontSize:11, fontWeight:600, fontFamily:'Segoe UI, sans-serif' }} axisLine={false} tickLine={false} tickFormatter={v=>fmtFn?fmtFn(v):fmtNum(v)}/>
          <YAxis type="category" dataKey="name" width={yAxisW} interval={0} tick={{ fill:'#0B1A4A', fontSize:11.5, fontFamily:'Segoe UI, sans-serif', fontWeight:500 }} axisLine={false} tickLine={false}/>
          <Tooltip content={<Tip/>} cursor={{ fill:'rgba(21,101,232,0.06)' }}/>
          <Bar dataKey="value" radius={7} maxBarSize={14}>
            {mapped.map((d,i)=><Cell key={i} fill={`url(#${gid}-${i})`}/>)}
            <LabelList dataKey="value" position="right" offset={6} formatter={v=>fmtFn?fmtFn(v):fmtNum(v)}
              style={{ fill:'#0B1A4A', fontSize:11.5, fontWeight:700, fontFamily:'Segoe UI, sans-serif' }}/>
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
});

/* filter chip: icon · label · (existing native select / date input, filling the chip) · chevron */
const FilterChip = ({ icon: Icon, label, disabled, children }) => (
  <label className={`pod-fchip${disabled ? ' is-disabled' : ''}`}>
    <span className="pod-fchip-icon" aria-hidden="true"><Icon size={16} strokeWidth={2.2}/></span>
    <span className="pod-fchip-label">{label}</span>
    {children}
    <ChevronDown className="pod-fchip-chev" size={14} strokeWidth={2.5} aria-hidden="true"/>
  </label>
);

/* KPI card — defined at module level (not inside PoDashboard) so the cards are not
   re-created / remounted every time a filter selection changes */
const KPI = ({ label:l, value, tone, icon }) => (
  <div className={`pod-kpi pod-kpi-${tone}`}>
    <span className="pod-kpi-icon" aria-hidden="true">{icon}</span>
    <div className="pod-kpi-text">
      <p className="pod-kpi-lbl">{l}</p>
      <p className="pod-kpi-val" title={value}>{value}</p>
    </div>
    {/* decorative gradient swoosh */}
    <svg className="pod-kpi-wave" viewBox="0 0 200 84" preserveAspectRatio="none" aria-hidden="true">
      <path className="w1" d="M20,84 C80,80 120,40 200,6 L200,84 Z"/>
      <path className="w2" d="M78,84 C128,78 160,46 200,26 L200,84 Z"/>
      <path className="w3" d="M44,84 C100,76 138,38 200,14"/>
    </svg>
  </div>
);

/* ════ MAIN ════ */
const PoDashboard = () => {
  // const [filters, setFilters] = useState({ grnDate:'', poSendDate:'', materialType:'', vendor:'', poStatus:'closed' ,potool:'' });
  const [filters, setFilters] = useState({
    grnDate: '', poSendDate: '', materialType: '', vendor: '',
    poStatus: 'closed', potool: '',
    year: '', quarter: '', month: ''   // ← new
});
  const [top10Contributors, setTop10Contributors] = useState([]);
  const [top10Countrywise,  setTop10Countrywise]  = useState([]);
  const [top10Vendorwise,   setTop10Vendorwise]    = useState([]);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);
  const [materialTypes, setMaterialTypes] = useState([]);
  const [vendors, setVendors] = useState([]);

  // const fetchData = useCallback(async (defaultYear=null, overrideFilters=null) => {
  //   setLoading(true); setError(null);
  //   try {
  //     const af = overrideFilters||filters;
  //     const params = {};
  //     params.grnDate = af.grnDate||defaultYear||new Date().getFullYear().toString();
  //     if (af.poSendDate)   params.poSendDate   = af.poSendDate;
  //     if (af.materialType) params.materialType = af.materialType;
  //     if (af.vendor)       params.vendor       = af.vendor;
  //     if (af.poStatus)     params.poStatus     = af.poStatus;
  //     if (af.potool) params.potool = af.potool;
  //     const res  = await fetchPoReportDetail(params);
  //     const data = res.data?.data||{};
  //     setTop10Contributors(data.top10Contributors||[]);
  //     setTop10Countrywise(data.top10Countrywise||[]);
  //     setTop10Vendorwise(data.top10Vendorwise||[]);
  //   } catch(err) {
  //     setError(err?.response?.data?.message||'Failed to fetch');
  //   } finally { setLoading(false); }
  // }, [filters]);


  const fetchData = useCallback(async (defaultYear=null, overrideFilters=null) => {
    setLoading(true); setError(null);
    try {
      const af = overrideFilters || filters;
      const params = {};

      const usingNewFilters = af.year || af.quarter || af.month;

      if (!usingNewFilters) {
        // Original default behavior — completely untouched
        params.grnDate = af.grnDate || defaultYear || new Date().getFullYear().toString();
      } else {
        // User picked Year/Quarter/Month — send those instead of grnDate
        if (af.year)    params.year    = af.year;
        if (af.quarter) params.quarter = af.quarter;
        if (af.month)   params.month   = af.month;
      }

      if (af.poSendDate)   params.poSendDate   = af.poSendDate;
      if (af.materialType) params.materialType = af.materialType;
      if (af.vendor)       params.vendor       = af.vendor;
      if (af.poStatus)     params.poStatus     = af.poStatus;
      if (af.potool)       params.potool       = af.potool;

      const res  = await fetchPoReportDetail(params);
      const data = res.data?.data || {};
      setTop10Contributors(data.top10Contributors || []);
      setTop10Countrywise(data.top10Countrywise || []);
      setTop10Vendorwise(data.top10Vendorwise || []);
    } catch(err) {
      setError(err?.response?.data?.message || 'Failed to fetch');
    } finally { setLoading(false); }
}, [filters]);

  const fetchMeta = useCallback(async () => {
    try {
      const res  = await fetchMaterialTypeVendor();
      const data = res.data?.data||{};
      setMaterialTypes(data.materialTypes||[]);
      setVendors(data.vendors||[]);
    } catch(e){ console.error(e); }
  }, []);

  useEffect(()=>{ fetchData(); fetchMeta(); },[]);

  const totals = {
    partVal:    top10Contributors.reduce((s,r)=>s+Number(r.totalvalueeuro||0),0),
    grnqty:   top10Contributors.reduce((s,r)=>s+Number(r.grnqty||0),0),
    countryVal: top10Countrywise.reduce((s,r)=>s+Number(r.totalvalueeuro||0),0),
    vendorVal:  top10Vendorwise.reduce((s,r)=>s+Number(r.totalvalueeuro||0),0),
  };

  const inp = { padding:'5px 8px', borderRadius:6, border:'1px solid #E2E8F0', fontSize:12, color:'#334155', background:'#F8FAFC', outline:'none', width:'100%', boxSizing:'border-box', fontFamily:'Segoe UI, sans-serif', fontWeight:600 };
  const lbl = { fontSize:12, color:'#462dea', fontWeight:700,   display:'block', marginBottom:2, fontFamily:'Segoe UI, sans-serif' };

  const noData = <p className="pod-nodata">No data</p>;

  // UI only: is there already applied data on screen? (derived from the existing data state)
  const hasShownData = top10Contributors.length > 0 || top10Countrywise.length > 0 || top10Vendorwise.length > 0;

  // Add near your other formatters
const fmtKpi = (v) => {
  const n = Number(v || 0);
  if (n === 0) return '€0';
  return `€${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};


const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1; // 1–12

const YEAR_OPTIONS = [CURRENT_YEAR - 1, CURRENT_YEAR]; // shows e.g. 2025, 2026 — extend range if needed

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const QUARTER_MONTHS = {
  1: [1, 2, 3],
  2: [4, 5, 6],
  3: [7, 8, 9],
  4: [10, 11, 12],
};

// How many quarters to show for a given year:
// - Past year → all 4 quarters
// - Current year → only quarters up to the current month
// - Future year → none yet
const getAvailableQuarters = (year) => {
  if (!year) return [1, 2, 3, 4];
  const y = Number(year);
  if (y < CURRENT_YEAR) return [1, 2, 3, 4];
  if (y > CURRENT_YEAR) return [];
  const currentQuarter = Math.ceil(CURRENT_MONTH / 3); // e.g. Aug (8) → Q3
  return Array.from({ length: currentQuarter }, (_, i) => i + 1);
};

const getAvailableMonths = (year, quarter) => {
  const y = Number(year);
  let months = quarter ? QUARTER_MONTHS[quarter] : [1,2,3,4,5,6,7,8,9,10,11,12];

  if (y === CURRENT_YEAR) {
    months = months.filter((m) => m <= CURRENT_MONTH);
  }
  return months;
};

const [expandedChart, setExpandedChart] = useState(null); // null | 'contributors' | 'qty' | 'country' | 'vendor'

useEffect(() => {
  const handleEsc = (e) => {
    if (e.key === "Escape") setExpandedChart(null);
  };
  window.addEventListener("keydown", handleEsc);
  return () => window.removeEventListener("keydown", handleEsc);
}, []);

  return (
    <div className="pod-wrap po-dashboard-scope">

      {/* ---------- Header: Nokia logo · divider · icon · title / subtitle · date ---------- */}
      <div className="pod-topbar">
        <div className="pod-brand">
          <div className="pod-brand-logo-wrap">
            <img className="pod-brand-logo" src={nokiaLogo} alt="Nokia" />
          </div>
          <span className="pod-brand-divider" aria-hidden="true" />
          <span className="pod-brand-icon" aria-hidden="true">
            <ShoppingCart size={26} strokeWidth={2.1} />
          </span>
          <div className="pod-brand-text">
            <h1 className="pod-page-title">Procurement Dashboard</h1>
            <p className="pod-page-sub">Purchase Order — Top 10 Analysis</p>
          </div>
        </div>
        <span className="pod-date-pill">
          <CalendarDays size={18} strokeWidth={2.2} />
          {new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}
        </span>
      </div>

      {/* ---------- Filters (existing controls + handlers, restyled as chips) ---------- */}
      <div className="pod-filter-bar">

        <FilterChip icon={CalendarDays} label="Year">
          <select className="pod-fchip-ctrl" value={filters.year} onChange={(e)=>{const year=e.target.value; setFilters(p=>({...p, year, quarter:'', month:''}));}}>
            <option value="">All Years</option>
            {YEAR_OPTIONS.map((y)=><option key={y} value={y}>{y}</option>)}
          </select>
        </FilterChip>

        <FilterChip icon={Layers} label="Quarter" disabled={!filters.year}>
          <select className="pod-fchip-ctrl" value={filters.quarter} onChange={(e)=>{const quarter=e.target.value; setFilters(p=>({...p, quarter, month:''}));}} disabled={!filters.year}>
            <option value="">All Quarters</option>
            {getAvailableQuarters(filters.year).map((q)=><option key={q} value={q}>{`Quarter ${q}`}</option>)}
          </select>
        </FilterChip>

        <FilterChip icon={CalendarDays} label="Month">
          <select className="pod-fchip-ctrl" value={filters.month} onChange={(e)=>setFilters(p=>({...p, month:e.target.value}))}>
            <option value="">All Months</option>
            {getAvailableMonths(filters.year, filters.quarter).map((m)=><option key={m} value={m}>{MONTH_NAMES[m-1]}</option>)}
          </select>
        </FilterChip>

        <FilterChip icon={Calendar} label="GRN Date">
          <input type="date" className="pod-fchip-ctrl" value={filters.grnDate} onChange={e=>setFilters(p=>({...p,grnDate:e.target.value}))}/>
        </FilterChip>

        <FilterChip icon={Calendar} label="PO Send Date">
          <input type="date" className="pod-fchip-ctrl" value={filters.poSendDate} onChange={e=>setFilters(p=>({...p,poSendDate:e.target.value}))}/>
        </FilterChip>

        <FilterChip icon={Cpu} label="Technology">
          <select className="pod-fchip-ctrl" value={filters.materialType} onChange={e=>setFilters(p=>({...p,materialType:e.target.value}))}>
            <option value="">All Material Types</option>
            {materialTypes.filter(m=>m?.trim()).map((m,i)=><option key={i} value={m}>{m}</option>)}
          </select>
        </FilterChip>

        <FilterChip icon={UsersRound} label="Vendor">
          <select className="pod-fchip-ctrl" value={filters.vendor} onChange={e=>setFilters(p=>({...p,vendor:e.target.value}))}>
            <option value="">All Vendors</option>
            {vendors.map((v,i)=><option key={i} value={v}>{v}</option>)}
          </select>
        </FilterChip>

        <FilterChip icon={CircleCheck} label="PO Status">
          <select className="pod-fchip-ctrl" value={filters.poStatus} onChange={e=>setFilters(p=>({...p,poStatus:e.target.value}))}>
            <option value="">All Status</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="manual close">Manual Close</option>
            <option value="cancelled">Cancelled</option>
            <option value="on hold">On Hold</option>
          </select>
        </FilterChip>

        <FilterChip icon={Wrench} label="PoTool">
          <select className="pod-fchip-ctrl" value={filters.potool} onChange={e=>setFilters(p=>({...p,potool:e.target.value}))}>
            <option value="">All PoTools</option>
            {["I-BUY","P20","SRM","Nokia Internal Transfer","RC Internal Transfer","Harvester"].map((opt,i)=>(
              <option key={i} value={opt}>{opt}</option>
            ))}
          </select>
        </FilterChip>

        {/* Apply = existing Search handler · Reset = existing Clear handler */}
        <div className="pod-filter-btns">
          <button type="button" className="pod-btn-apply" onClick={()=>fetchData()}>
            {loading ? <i className="pod-btn-spin" aria-hidden="true"/> : <Search size={15} strokeWidth={2.5} />} Apply
          </button>
          <button type="button" className="pod-btn-reset" onClick={()=>{ const c={grnDate:'',poSendDate:'',materialType:'',vendor:'',poStatus:'closed',potool:'',year:'',quarter:'',month:''}; setFilters(c); fetchData(new Date().getFullYear().toString(),c); }}>
            <RotateCcw size={14} strokeWidth={2.5} /> Reset
          </button>
        </div>
      </div>

      {error && <div className="pod-error">{error}</div>}
      {/* Full-page loader only on the first load (nothing to show yet). On Apply / Reset the
          current KPIs and charts stay visible and are replaced only when the response arrives;
          on an error the previous data stays as it is. */}
      {loading && !hasShownData && <div className="pod-loading"><i aria-hidden="true"/> Loading…</div>}

      {(!loading || hasShownData) && (<>
        {/* ---------- KPI cards ---------- */}
        <div className="pod-kpis">
          <KPI label="Top 10 Part Value" value={fmtKpi(totals.partVal)}     tone="purple"  icon={<Boxes size={26} strokeWidth={2}/>}/>
          <KPI label="Total Order Qty"   value={fmtFullNum(totals.grnqty)}  tone="cyan"    icon={<Layers size={26} strokeWidth={2}/>}/>
          <KPI label="Country Total"     value={fmtKpi(totals.countryVal)}  tone="green"   icon={<Globe size={26} strokeWidth={2}/>}/>
          <KPI label="Vendor Total"      value={fmtKpi(totals.vendorVal)}   tone="magenta" icon={<UsersRound size={26} strokeWidth={2}/>}/>
        </div>

        {/* ---------- Charts — 2 × 2, fills the remaining height ---------- */}
        <div className="pod-charts">

          <Card title="Top 10 Contributors by Value" icon={ChartColumn} onExpand={()=>setExpandedChart('contributors')}>
            {top10Contributors.length===0 ? noData : <HBar data={top10Contributors} palette={NK_BAR} valKey="totalvalueeuro" nameKey="partcode" fmtFn={fmtEuro} tipFmtFn={fmtFull}/>}
          </Card>

          <Card title="Top 10 Part as per Qty" icon={ChartPie} onExpand={()=>setExpandedChart('qty')}>
            {top10Contributors.length===0 ? noData : <PieComp data={top10Contributors} palette={NK_QTY} valKey="grnqty" nameKey="partcode" fmtFn={fmtNum} tipFmtFn={fmtFullNum} centerValue={fmtFullNum(totals.grnqty)}/>}
          </Card>

          <Card title="Country Wise Cost & Vendor Count" icon={Globe} onExpand={()=>setExpandedChart('country')}>
            {top10Countrywise.length===0 ? noData : <PieComp data={top10Countrywise} palette={NK_SHARE} valKey="totalvalueeuro" nameKey="country" fmtFn={fmtEuro} tipFmtFn={fmtFull} centerValue={fmtEuro(totals.countryVal)} legendTitle="Country" legendValueTitle="Cost"/>}
          </Card>

          <Card title="Vendor Wise Cost & Part Count" icon={UsersRound} onExpand={()=>setExpandedChart('vendor')}>
            {top10Vendorwise.length===0 ? noData : <PieComp data={top10Vendorwise} palette={NK_SHARE} valKey="totalvalueeuro" nameKey="vendorName" fmtFn={fmtEuro} tipFmtFn={fmtFull} centerValue={fmtEuro(totals.vendorVal)} legendTitle="Vendor" legendValueTitle="Cost"/>}
          </Card>

        </div>

        {/* Expanded chart modal — same data, rendered larger */}
        {expandedChart === 'contributors' && (
          <ChartModal title="Top 10 Contributors by Value" icon={ChartColumn} onClose={()=>setExpandedChart(null)}>
            {top10Contributors.length===0 ? noData : <HBar data={top10Contributors} palette={NK_BAR} valKey="totalvalueeuro" nameKey="partcode" fmtFn={fmtEuro} tipFmtFn={fmtFull}/>}
          </ChartModal>
        )}

        {expandedChart === 'qty' && (
          <ChartModal title="Top 10 Part as per Qty" icon={ChartPie} onClose={()=>setExpandedChart(null)}>
            {top10Contributors.length===0 ? noData : <PieComp data={top10Contributors} palette={NK_QTY} valKey="grnqty" nameKey="partcode" fmtFn={fmtNum} tipFmtFn={fmtFullNum} centerValue={fmtFullNum(totals.grnqty)}/>}
          </ChartModal>
        )}

        {expandedChart === 'country' && (
          <ChartModal title="Country Wise Cost & Vendor Count" icon={Globe} onClose={()=>setExpandedChart(null)}>
            {top10Countrywise.length===0 ? noData : <PieComp data={top10Countrywise} palette={NK_SHARE} valKey="totalvalueeuro" nameKey="country" fmtFn={fmtEuro} tipFmtFn={fmtFull} centerValue={fmtEuro(totals.countryVal)} legendTitle="Country" legendValueTitle="Cost"/>}
          </ChartModal>
        )}

        {expandedChart === 'vendor' && (
          <ChartModal title="Vendor Wise Cost & Part Count" icon={UsersRound} onClose={()=>setExpandedChart(null)}>
            {top10Vendorwise.length===0 ? noData : <PieComp data={top10Vendorwise} palette={NK_SHARE} valKey="totalvalueeuro" nameKey="vendorName" fmtFn={fmtEuro} tipFmtFn={fmtFull} centerValue={fmtEuro(totals.vendorVal)} legendTitle="Vendor" legendValueTitle="Cost"/>}
          </ChartModal>
        )}
      </>)}
    </div>
  );
};

export default PoDashboard;
