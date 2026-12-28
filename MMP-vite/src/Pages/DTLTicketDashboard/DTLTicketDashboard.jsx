import React, { useState, useEffect, useRef } from 'react';
import ReworkerSummaryTextfiled from "../../components/ReworkerSummary/ReworkerSummaryTextfiled";
import { fetchDTLSummaryDashboard, fetchDTLSummaryDashboardPartcodeList } from '../../Services/Services_09';
import {
  Chart as ChartJS, BarElement, CategoryScale,
  LinearScale, Tooltip, Legend
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import ChartDataLabels from 'chartjs-plugin-datalabels';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend, ChartDataLabels);

// ---- UI only: Nokia redesign (icons, logo, page styles, chart colours) ----
import {
  Ticket, Barcode, Users, Calendar, CalendarDays, CalendarRange,
  ChevronDown, Search, RotateCcw, ChartColumn, Boxes
} from 'lucide-react';
import nokiaLogo from '../../assets/Nokia-Logo.png';
import './DTLTicketDashboard.css';

// Nokia palette used by the charts and the HTML legends ([dark, light] gradient stops)
const DTL = {
  navy: '#0B1A4A',
  grid: 'rgba(11, 26, 74, 0.07)',
  axis: '#CBD5E1',
  blue: ['#0D47CC', '#3B86F7'],
  green: ['#239B3A', '#5ACF4F'],
  wGreen: ['#0E8F55', '#2FC27A'],
  magenta: ['#C2187E', '#EE4FB0'],
};
// requester-type cards cycle through these looks (wave colour + bar colours), as in the reference
const DTL_REQ_THEMES = [
  { cls: '',             ticket: ['#7B2FE0', '#B06AF5'], part: ['#78C116', '#B8EC3E'], ticketText: '#5B21B6', partText: '#4D9A0A' },
  { cls: 'dtl-rcard-t1', ticket: ['#7B2FE0', '#B06AF5'], part: ['#0AA2DE', '#34DAF5'], ticketText: '#5B21B6', partText: '#0891B2' },
  { cls: 'dtl-rcard-t2', ticket: ['#7B2FE0', '#B06AF5'], part: ['#78C116', '#B8EC3E'], ticketText: '#5B21B6', partText: '#4D9A0A' },
  { cls: 'dtl-rcard-t3', ticket: ['#7B2FE0', '#B06AF5'], part: ['#78C116', '#B8EC3E'], ticketText: '#5B21B6', partText: '#4D9A0A' },
];

// vertical gradient (bottom → top) for column bars
const dtlVGradient = ([dark, light]) => (context) => {
  const { ctx, chartArea } = context.chart;
  if (!chartArea) return dark;
  const g = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
  g.addColorStop(0, dark);
  g.addColorStop(1, light);
  return g;
};
const dtlTooltip = {
  backgroundColor: DTL.navy,
  titleFont: { weight: '700', size: 12 },
  bodyFont: { weight: '600', size: 12 },
  padding: 10,
  cornerRadius: 8,
  boxPadding: 4,
};
// rotated in-bar value labels are drawn only when they fit inside the bar (no overlap / clipping)
const dtlBarLabelFits = (ctx) => {
  const v = ctx.dataset.data[ctx.dataIndex];
  if (!v) return false;
  const el = ctx.chart.getDatasetMeta(ctx.datasetIndex).data[ctx.dataIndex];
  if (!el) return false;
  const { width, y, base } = el.getProps(['width', 'y', 'base'], true);
  const text = v >= 1000 ? (v / 1000).toFixed(1) + 'K' : String(v);
  return width >= 13 && Math.abs(base - y) >= text.length * 7 + 6;
};

// filter chip: icon · (existing dropdown component) · chevron.
// allText is shown under the label while the dropdown has no selection.
const DtlFilterChip = ({ icon: Icon, allText, children }) => (
  <div className="dtl-fchip" style={{ '--dtl-all': JSON.stringify(String(allText || 'All')) }}>
    <span className="dtl-fchip-icon"><Icon size={20} strokeWidth={2.2} /></span>
    {children}
    <ChevronDown className="dtl-fchip-chev" size={17} strokeWidth={2.4} />
  </div>
);

const DTLTicketDashboard = () => {
  const currentYear = new Date().getFullYear().toString();

  const years  = ["2025", "2026"];
  const months = ["January","February","March","April","May","June",
                  "July","August","September","October","November","December"];
  const statusOptions = ["Ongoing", "Closed", "Pending"];

  const statusMap        = { Ongoing: "MSC00003", Closed: "MSC00004", Pending: "MSC00002" };
  const reverseStatusMap = Object.fromEntries(Object.entries(statusMap).map(([k,v])=>[v,k]));

  const [year,          setYear]          = useState(currentYear);
  const [weeks,         setWeeks]         = useState([]);
  const [resetKey,      setResetKey]      = useState(0);
  const [weekResetKey,  setWeekResetKey]  = useState(0);
  const [clearButton,   setClearButton]   = useState(false);
  const [clickedBar,    setClickedBar]    = useState(false);

  // ── chart data states ───────────────────────────────────────────────────────
  const [monthlySummary,       setMonthlySummary]       = useState([]);
  const [weeklySummary,        setWeeklySummary]        = useState([]);
  const [requesterTypeSummary, setRequesterTypeSummary] = useState([]);
    const [partcodeList,        setPartcodeList]        = useState([]);
      const [requesterTypeList,        setRequesterTypeList]        = useState([]);

  const [filters, setFilters] = useState({
    partcode:      "",
    requestertype: "",
    status:        "",
    year:          currentYear,
    month:         "",
    week:          "",
    startDate:     "",
    endDate:       "",
  });

  // populate week dropdown whenever year changes
  useEffect(() => {
    setWeeks(year ? Array.from({ length: 52 }, (_, i) => `Week ${i + 1}`) : []);
  }, [year]);

  // re-fetch whenever filters change
  useEffect(() => { fetchDashboard(); }, [filters]);

  useEffect(() => {
     fetchDashboardPartcodeList();
     }, []);

  const fetchDashboard = async () => {
    try {
      const res  = await fetchDTLSummaryDashboard(filters);
    //   const data = res.data || {};
    const data = res.data.data || {};

      if (!clickedBar) setMonthlySummary(data.monthlySummary || []);
      setWeeklySummary(data.weeklySummary               || []);
      setRequesterTypeSummary(data.requesterTypeSummary || []);
    } catch {
      setMonthlySummary([]);
      setWeeklySummary([]);
      setRequesterTypeSummary([]);
    }
  };

  const fetchDashboardPartcodeList = async () => {
    try {
      const res  = await fetchDTLSummaryDashboardPartcodeList();
    //   const data = res.data || {};
    const data = res.data || {};

      
      setPartcodeList(data.partcodes               || []);
      setRequesterTypeList(data.requestertypes || []);
    } catch {
        setPartcodeList([]);
        setRequesterTypeList([]);
    }
  };

  const handleFilterChange = (key, value) => {
    setClearButton(true);
    setClickedBar(false);

    let final = value;
    if (key === "month") {
      const idx = months.indexOf(value) + 1;
      final = idx.toString().padStart(2, "0");
    }
    if (key === "status") final = statusMap[value] || value;

    setFilters(prev => ({ ...prev, [key]: final }));
  };

  const formClear = () => {
    setFilters({
      partcode:"", requestertype:"", status:"",
      year: currentYear, month:"", week:"",
      startDate:"", endDate:""
    });
    setYear(currentYear);
    setClickedBar(false);
    setClearButton(false);
    setResetKey(p => p + 1);
    setWeekResetKey(p => p + 1);
  };

  // ── shared datalabels plugin config ─────────────────────────────────────────
  const datalabelsCenter = {
    color: '#fff', anchor: 'center', align: 'center',
    font: { weight: 'bold', size: 11 }, rotation: -90,
    display: dtlBarLabelFits, clip: true,
    formatter: v => v >= 1000 ? (v / 1000).toFixed(1) + 'K' : v,
  };

  // shared visual axis styling (UI only)
  const dtlXAxis = (fontSize) => ({
    grid: { display: false },
    border: { color: DTL.axis },
    ticks: { color: DTL.navy, font: { size: fontSize, weight: '700' }, autoSkipPadding: 4 },
  });
  const dtlYAxis = {
    beginAtZero: true,
    grid: { color: DTL.grid },
    border: { display: false },
    ticks: { color: DTL.navy, font: { size: 11, weight: '600' }, padding: 6,
             callback: v => v >= 1000 ? (v/1000).toFixed(1)+'K' : v },
  };

  // ── Monthly chart ────────────────────────────────────────────────────────────
  const monthChartData = {
    labels: monthlySummary.map(d => `P${d.month}`),
    datasets: [
      {
        label: 'Total Tickets',
        data: monthlySummary.map(d => d.totalTicket),
        backgroundColor: dtlVGradient(DTL.blue), borderRadius: 5, borderSkipped: 'start',
        barPercentage: 0.84, categoryPercentage: 0.72, maxBarThickness: 46,
      },
      {
        label: 'Total Partcodes',
        data: monthlySummary.map(d => d.totalPartcode),
        backgroundColor: dtlVGradient(DTL.green), borderRadius: 5, borderSkipped: 'start',
        barPercentage: 0.84, categoryPercentage: 0.72, maxBarThickness: 46,
      },
    ],
  };

  const monthChartOptions = {
    responsive: true, maintainAspectRatio: false,
    onClick: (_, elements) => {
      if (!elements.length) return;
      setClickedBar(true); setClearButton(true);
      const m = monthlySummary[elements[0].index].month;
      setWeekResetKey(p => p + 1);
      setFilters(prev => ({ ...prev, month: String(m).padStart(2,'0'), week: '' }));
    },
    plugins: {
      legend: { display: false },
      tooltip: { ...dtlTooltip, callbacks: { label: ctx => ctx.parsed.y } },
      datalabels: datalabelsCenter,
    },
    scales: {
      x: { ...dtlXAxis(12), ticks: { ...dtlXAxis(12).ticks, maxRotation: 0 } },
      y: dtlYAxis,
    },
  };

  // ── Weekly chart ─────────────────────────────────────────────────────────────
  const weekChartData = {
    labels: weeklySummary.map(d => `W${d.week}`),
    datasets: [
      {
        label: 'Total Tickets',
        data: weeklySummary.map(d => d.totalTicket),
        backgroundColor: dtlVGradient(DTL.wGreen), borderRadius: 3, borderSkipped: 'start',
        barPercentage: 0.88, categoryPercentage: 0.78, maxBarThickness: 22,
      },
      {
        label: 'Total Partcodes',
        data: weeklySummary.map(d => d.totalPartcode),
        backgroundColor: dtlVGradient(DTL.magenta), borderRadius: 3, borderSkipped: 'start',
        barPercentage: 0.88, categoryPercentage: 0.78, maxBarThickness: 22,
      },
    ],
  };

  const weekChartOptions = {
    responsive: true, maintainAspectRatio: false,
    onClick: (_, elements) => {
      if (!elements.length) return;
      setClickedBar(true); setClearButton(true);
      const w = weeklySummary[elements[0].index].week;
      setFilters(prev => ({ ...prev, week: w }));
    },
    plugins: {
      legend: { display: false },
      tooltip: { ...dtlTooltip, callbacks: { label: ctx => ctx.parsed.y } },
      datalabels: datalabelsCenter,
    },
    scales: {
      x: { ...dtlXAxis(10.5), ticks: { ...dtlXAxis(10.5).ticks, maxRotation: 0 } },
      y: dtlYAxis,
    },
  };

  // ---- weekly chart: horizontal scroll (UI only) ----
  // 17 week groups fill the visible width; more weeks widen the plot and it scrolls.
  // All weeks from the API are drawn; the Y-axis is drawn by a narrow copy of the same
  // chart in a sticky column, so it stays fixed while the bars scroll.
  const DTL_WEEKS_VISIBLE = 17;
  const DTL_WEEK_AXIS_W = 50;                                    // px, fixed Y-axis column
  const dtlWeekCount = weekChartData.labels.length;
  const dtlWeekXAxisH = (scale) => { scale.height = 28; };       // same x-axis height in both → same y scale
  const dtlWeekMainOptions = {
    ...weekChartOptions,
    scales: {
      x: { ...weekChartOptions.scales.x, afterFit: dtlWeekXAxisH },
      y: {
        ...weekChartOptions.scales.y,
        ticks: { ...weekChartOptions.scales.y.ticks, display: false },
        afterFit: (scale) => { scale.width = 0; },
      },
    },
  };
  const dtlWeekAxisData = {
    labels: weekChartData.labels,
    datasets: weekChartData.datasets.map(d => ({ ...d, backgroundColor: 'transparent' })),
  };
  const dtlWeekAxisOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    events: [],
    plugins: {
      legend: { display: false },
      tooltip: { enabled: false },
      datalabels: { display: false },
    },
    scales: {
      x: {
        ...weekChartOptions.scales.x,
        ticks: { ...weekChartOptions.scales.x.ticks, color: 'transparent' },
        afterFit: dtlWeekXAxisH,
      },
      y: {
        ...weekChartOptions.scales.y,
        grid: { display: false },
        afterFit: (scale) => { scale.width = DTL_WEEK_AXIS_W; },
      },
    },
  };

  // ── Requester Type chart (horizontal) ────────────────────────────────────────
  const reqChartData = {
    labels: requesterTypeSummary.map(d => d.requestertype),
    datasets: [
      {
        label: 'Total Tickets',
        data: requesterTypeSummary.map(d => d.totalTicket),
        backgroundColor: '#7f3fbf', borderRadius: 3, borderSkipped: false,
        barPercentage: 0.6, categoryPercentage: 0.7,
      },
      {
        label: 'Total Partcodes',
        data: requesterTypeSummary.map(d => d.totalPartcode),
        backgroundColor: '#e07b00', borderRadius: 3, borderSkipped: false,
        barPercentage: 0.6, categoryPercentage: 0.7,
      },
    ],
  };

  const reqChartOptions = {
    indexAxis: 'y', responsive: true, maintainAspectRatio: false,
    onClick: (_, elements) => {
      if (!elements.length) return;
      setClickedBar(true); setClearButton(true);
      const rt = requesterTypeSummary[elements[0].index].requestertype;
      setFilters(prev => ({ ...prev, requestertype: rt }));
    },
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ctx.parsed.x } },
      datalabels: {
        color: '#fff', anchor: 'center', align: 'center',
        font: { weight: 'bold', size: 11 },
        formatter: v => v >= 1000 ? (v/1000).toFixed(1)+'K' : v,
      },
    },
    scales: {
      x: { display: false, grid: { display: false } },
      y: { grid: { display: false }, ticks: { color: '#555', font: { size: 11 } } },
    },
    layout: { padding: { right: 10 } },
  };

  const Legend = ({ items }) => (
    <div className="dtl-legend">
      {items.map(({ color, label }) => (
        <span key={label} className="dtl-legend-item">
          <i style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );

  return (
    <div className="dtl-wrap">
      {/* ---------- Header: Nokia logo · divider · ticket icon · title / subtitle · date ---------- */}
      <div className="dtl-topbar">
        <div className="dtl-brand">
          <div className="dtl-brand-logo-wrap">
            <img className="dtl-brand-logo" src={nokiaLogo} alt="Nokia" />
          </div>
          <span className="dtl-brand-divider" aria-hidden="true" />
          <span className="dtl-brand-icon" aria-hidden="true">
            <Ticket size={34} strokeWidth={2.2} />
          </span>
          <div className="dtl-brand-text">
            <h1 className="dtl-page-title">DTL Ticket Dashboard</h1>
            <p className="dtl-page-sub">Ticket Performance Overview &amp; Insights</p>
          </div>
        </div>
        <span className="dtl-date-pill">
          <CalendarDays size={18} strokeWidth={2.2} />
          {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
        </span>
      </div>

      {/* ---------- Filter bar (existing filters + handlers, restyled as chips) ---------- */}
      <div className='dtl-filter-bar' key={resetKey}>

        <DtlFilterChip icon={Barcode} allText="All Partcodes">
          <ReworkerSummaryTextfiled
            label="Partcode"
            options={partcodeList}
            onChange={v => handleFilterChange("partcode", v)}
          />
        </DtlFilterChip>

        <DtlFilterChip icon={Users} allText={filters.requestertype || "All Requester Types"}>
          <ReworkerSummaryTextfiled
            label="Requester Type"
            options={requesterTypeList}
            onChange={v => handleFilterChange("requestertype", v)}
          />
        </DtlFilterChip>

        {/* <ReworkerSummaryTextfiled label="Status" options={statusOptions}
          onChange={v => handleFilterChange("status", v)} /> */}

        <DtlFilterChip icon={Calendar} allText={filters.year || "All Years"}>
          <ReworkerSummaryTextfiled label="Year" options={years}
            onChange={v => { setYear(v); handleFilterChange("year", v); }} />
        </DtlFilterChip>

        <DtlFilterChip icon={CalendarDays} allText={months[parseInt(filters.month, 10) - 1] || "All Months"}>
          <ReworkerSummaryTextfiled label="Month" options={months}
            onChange={v => handleFilterChange("month", v)} />
        </DtlFilterChip>

        <DtlFilterChip icon={CalendarRange} allText={filters.week ? `Week ${filters.week}` : "All Weeks"}>
          <ReworkerSummaryTextfiled key={weekResetKey} label="Week" options={weeks}
            onChange={v => {
              const w = parseInt(v.replace("Week ", ""));
              handleFilterChange("week", w);
            }} />
        </DtlFilterChip>

        {/* Start Date */}
        <div className="dtl-fchip dtl-fchip-date">
          <span className="dtl-fchip-icon"><CalendarDays size={20} strokeWidth={2.2} /></span>
          <div className="dtl-fchip-body">
            <label className="dtl-fchip-label">Start Date</label>
            <input type="date" className="dtl-date-input" value={filters.startDate}
              onChange={e => {
                setClearButton(true);
                setFilters(prev => ({ ...prev, startDate: e.target.value }));
              }} />
          </div>
        </div>

        {/* End Date */}
        <div className="dtl-fchip dtl-fchip-date">
          <span className="dtl-fchip-icon"><CalendarDays size={20} strokeWidth={2.2} /></span>
          <div className="dtl-fchip-body">
            <label className="dtl-fchip-label">End Date</label>
            <input type="date" className="dtl-date-input" value={filters.endDate}
              onChange={e => {
                setClearButton(true);
                setFilters(prev => ({ ...prev, endDate: e.target.value }));
              }} />
          </div>
        </div>

        <div className="dtl-filter-btns">
          {/* Apply → re-runs the existing dashboard fetch with the current filters */}
          <button type="button" className="dtl-btn-apply" onClick={() => fetchDashboard()}>
            <Search size={18} strokeWidth={2.4} /> Apply
          </button>
          {/* Reset → existing formClear handler (previously the "Clear" button) */}
          <button type="button" className={`dtl-btn-reset${clearButton ? ' is-active' : ''}`} onClick={formClear}>
            <RotateCcw size={17} strokeWidth={2.4} /> Reset
          </button>
        </div>
      </div>

      {/* ---------- Row 1: Monthly + Weekly ---------- */}
      <div className='dtl-row-charts'>

        {/* Monthly */}
        <section className="dtl-card">
          <header className="dtl-card-band">
            <ChartColumn size={18} strokeWidth={2.6} />
            <span>Ticket &amp; Partcode Count — Monthly</span>
          </header>
          <div className="dtl-card-body">
            <Legend items={[
              { color: DTL.blue[0], label: 'Ticket Count' },
              { color: DTL.green[0], label: 'Partcode Count' },
            ]} />
            <div className="dtl-chart-box">
              <Bar data={monthChartData} options={monthChartOptions} />
            </div>
          </div>
        </section>

        {/* Weekly */}
        <section className="dtl-card">
          <header className="dtl-card-band">
            <ChartColumn size={18} strokeWidth={2.6} />
            <span>Ticket &amp; Partcode Count — Weekly</span>
          </header>
          <div className="dtl-card-body">
            <Legend items={[
              { color: DTL.wGreen[0], label: 'Ticket Count' },
              { color: DTL.magenta[0], label: 'Partcode Count' },
            ]} />
            <div className="dtl-chart-box dtl-xscroll">
              <div
                className="dtl-xscroll-track"
                style={{ '--dtl-weeks': dtlWeekCount, '--dtl-weeks-visible': DTL_WEEKS_VISIBLE, '--dtl-axis-w': `${DTL_WEEK_AXIS_W}px` }}
              >
                <div className="dtl-xscroll-axis" aria-hidden="true">
                  <Bar data={dtlWeekAxisData} options={dtlWeekAxisOptions} />
                </div>
                <div className="dtl-xscroll-plot">
                  <Bar data={weekChartData} options={dtlWeekMainOptions} />
                </div>
              </div>
            </div>
          </div>
        </section>

      </div>

{/* ── Bottom Row: Requester Type ───────────────────────── */}
{/* <div style={{ padding: '0 16px 16px' }}>
  <div style={{
    padding: 16,
    borderRadius: 8,
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    background: '#fff',
    border: '1px solid #e6c6c6',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
  }}>
    <div style={{ textAlign: 'center', marginBottom: 10, fontSize: 15, color: 'Blue' }}>
      Ticket &amp; Partcode Count — By Requester Type
    </div>
    <Legend items={[
      { color: '#7f3fbf', label: 'Total Tickets' },
      { color: '#e07b00', label: 'Total Partcodes' },
    ]} />
    <div style={{
      position: 'relative',
      height: `${Math.max(
        requesterTypeSummary.filter(d => d.requestertype).length * 55 + 60,
        200
      )}px`,
    }}>
      <Bar data={reqChartData} options={reqChartOptions} />
    </div>
  </div>
</div> */}

      {/* ---------- Row 2: one card per Requester Type ---------- */}
      <section className="dtl-req">
        <header className="dtl-req-band">
          <Boxes size={20} strokeWidth={2.4} />
          <span>Ticket &amp; Partcode Count — by Requester Type</span>
        </header>

        <div className="dtl-req-grid">
          {requesterTypeSummary
            .filter(d => d.requestertype)           // skip null
            .map((item, i) => {
              const theme = DTL_REQ_THEMES[i % DTL_REQ_THEMES.length];
              return (
                <div
                  key={item.requestertype}
                  className={`dtl-rcard ${theme.cls}`}
                  onClick={() => {
                    setClickedBar(true);
                    setClearButton(true);
                    setFilters(prev => ({ ...prev, requestertype: item.requestertype }));
                  }}
                >
                  {/* Type label */}
                  <div className="dtl-rcard-title" title={item.requestertype}>
                    {item.requestertype}
                  </div>

                  {/* Mini bar chart */}
                  <div className="dtl-rcard-chart">
                    <Bar
                      data={{
                        labels: ['Ticket Count', 'Partcode Count'],
                        datasets: [{
                          data: [item.totalTicket, item.totalPartcode],
                          backgroundColor: ctx => dtlVGradient(ctx.dataIndex === 0 ? theme.ticket : theme.part)(ctx),
                          borderRadius: { topLeft: 4, topRight: 4 },
                          borderSkipped: false,
                          barPercentage: 0.74,
                          categoryPercentage: 0.84,
                          maxBarThickness: 120,
                        }],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        layout: { padding: { top: 24, left: 4, right: 4 } },
                        plugins: {
                          legend: { display: false },
                          tooltip: { ...dtlTooltip, displayColors: false, callbacks: { label: ctx => ctx.parsed.y } },
                          datalabels: {
                            color: ctx => ctx.dataIndex === 0 ? theme.ticketText : theme.partText,
                            anchor: 'end',
                            align: 'end',
                            offset: 2,
                            clamp: true,
                            font: { weight: 'bold', size: 15 },
                            formatter: v => v >= 1000 ? (v / 1000).toFixed(1) + 'K' : v,
                          },
                        },
                        scales: {
                          x: {
                            grid: { display: false },
                            border: { color: DTL.axis },
                            ticks: { color: DTL.navy, font: { size: 12, weight: '600' }, maxRotation: 0, autoSkip: false },
                          },
                          y: { display: false, beginAtZero: true },
                        },
                      }}
                    />
                  </div>

                  {/* Count summary below chart */}
                  <div className="dtl-rcard-sum">
                    <div>
                      <span>Tickets</span>
                      <strong style={{ color: theme.ticketText }}>{item.totalTicket}</strong>
                    </div>
                    <div>
                      <span>Partcodes</span>
                      <strong style={{ color: theme.partText }}>{item.totalPartcode}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </section>

    </div>
  );
};

export default DTLTicketDashboard;