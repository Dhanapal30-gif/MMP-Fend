import React, { useState, useEffect, useRef } from 'react';

import IssuanceReportTextFiled from "../../components/IssuanceReport/IssuanceReportTextFiled";
import IssuanceReportTable from "../../components/IssuanceReport/IssuanceReportTable";
import ReworkerSummaryTextfiled from "../../components/ReworkerSummary/ReworkerSummaryTextfiled";
import { FaFileExcel } from "react-icons/fa";
import CustomDialog from "../../components/Com_Component/CustomDialog";
import LoadingOverlay from "../../components/Com_Component/LoadingOverlay";
import { downloadIssuanceReportFilter, downloadReceivingReportFilter, fetchPartcodeDasboard, fetchPartcodeReport, fetchReworkDashboard, getIssuanceReportDetailFilter, getRecevingReportDetailFilter } from '../../Services/Services_09';
import { downloadLocalReport, downloadLocalReportFilter, downloadLocalReportSearch, fetchBoardSerialNumber, fetchProduct_Partcode, fetchproductPtl, fetchRepaier, getindiviualDetailFilter, getindiviualDetailFind, getLocalDetailFind, getLocalINdiviual, getLocalMaster, getLocalReport, getLocalReportDetailFilter, savePTLRepaier, savePTLRequest, savePTLStore } from '../../Services/Services_09';
import { Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS, BarElement, CategoryScale, LinearScale,
  Tooltip, Legend, ArcElement
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

import ChartDataLabels from 'chartjs-plugin-datalabels';

ChartJS.register(BarElement, ArcElement, CategoryScale, LinearScale, Tooltip, Legend, ChartDataLabels);

// ---- UI only: Nokia redesign (funnel chart, icons, logo, page styles) ----
import {
  ChartNoAxesColumnIncreasing, ChartColumn, ChartBarDecreasing, ChartColumnIncreasing,
  CalendarDays, Calendar, CalendarRange, Cpu, Box, Barcode, Layers, Users, CircleCheck,
  ChevronDown, Search, RotateCcw, Funnel, EllipsisVertical
} from 'lucide-react';
import nokiaLogo from '../../assets/Nokia-Logo.png';
import './ReworkerSummaryDashboard.css';

// Nokia palette used by the charts and the HTML legends
const RSD = {
  navy: '#0B1A4A',
  grid: 'rgba(11, 26, 74, 0.07)',
  green: ['#0E8F55', '#25B872'],
  blue: ['#1453D6', '#3B86F7'],
  teal: ['#0FA978', '#34D39C'],
  magenta: ['#D0127C', '#F04BA2'],
  cyan: ['#0AA2DE', '#2AD4F2'],
  purple: ['#8B2FE6', '#C58AF8'],
  lime: ['#5FB510', '#A3E635'],
};
// funnel segments, top → bottom (blue, purple, lime, then cyan / magenta if there are more types)
const RSD_FUNNEL_COLORS = [
  { from: '#1A56E0', to: '#2F7BF5', text: '#FFFFFF' },
  { from: '#A24DE6', to: '#C07BF3', text: '#FFFFFF' },
  { from: '#7CC417', to: '#9BDD2A', text: '#0B1A4A' },
  { from: '#0A9FD8', to: '#2AD4F2', text: '#FFFFFF' },
  { from: '#D0127C', to: '#F04BA2', text: '#FFFFFF' },
];
const RSD_FUNNEL_MIN_W = 36;   // bottom width of the last segment, % of the funnel width

// vertical gradient (bottom → top) for column bars
const rsdVGradient = ([dark, light]) => (context) => {
  const { ctx, chartArea } = context.chart;
  if (!chartArea) return dark;
  const g = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
  g.addColorStop(0, dark);
  g.addColorStop(1, light);
  return g;
};
// horizontal gradient (left → right) for horizontal bars
const rsdHGradient = ([dark, light]) => (context) => {
  const { ctx, chartArea } = context.chart;
  if (!chartArea) return dark;
  const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
  g.addColorStop(0, dark);
  g.addColorStop(1, light);
  return g;
};
const rsdTooltip = {
  backgroundColor: RSD.navy,
  titleFont: { weight: '700', size: 12 },
  bodyFont: { weight: '600', size: 12 },
  padding: 10,
  cornerRadius: 8,
  displayColors: false,
};
const rsdTicks = { color: RSD.navy, font: { size: 12, weight: '600' } };

// filter chip: icon · (existing dropdown component) · chevron.
// allText is shown under the label while the dropdown has no selection.
const RsdFilterChip = ({ icon: Icon, allText, children }) => (
  <div className="rsd-fchip" style={{ '--rsd-all': JSON.stringify(String(allText || 'All')) }}>
    <span className="rsd-fchip-icon"><Icon size={20} strokeWidth={2.2} /></span>
    {children}
    <ChevronDown className="rsd-fchip-chev" size={17} strokeWidth={2.4} />
  </div>
);


const ReworkerSummaryDashboard = () => {

  const [partcodes, setPartcodes] = useState([]);
  const [productnames, setProductnames] = useState([]);
  const [boardserialnumbers, setBoardserialnumbers] = useState([]);
  const [types, setTypes] = useState([]);
  const [recordstatuses, setRecordstatuses] = useState([]);
  const [reworkernames, setReworkerNames] = useState([]);
  const [typeSummary, setTypeSummary] = useState([]);
  const [weeklyData, setWeeklyData] = useState([]);
  const [totalSummary, setTotalSummary] = useState([]);
  const [totalPartcode, setTotalPartcode] = useState([]);
  const [totalReworkerQty, setTotalReworkQty] = useState([]);
  const [totalProductSummary, setProductSummary] = useState([]);
  const [reworkBar, setReworkBar] = useState(false);
  const [clearButton, setClearButton] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [weekResetKey, setWeekResetKey] = useState(0);

  const years = ["2023", "2024", "2025", "2026"];
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const statusMap = {
    "MSC00001": "Not Start",
    "MSC00003": "Ongoing",
    "MSC00004": "Closed",
    "MSC00005": "Reject"
  };

  const currentYear = new Date().getFullYear().toString();

  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState("");
  const [weeks, setWeeks] = useState([]);
  const [filters, setFilters] = useState({
    partcode: "",
    productname: "",
    boardserialnumber: "",
    type: "",
    reworkname: "",
    status: "",
    year: currentYear,
    month: "",
    week: "" ,startDate: "", endDate: "" 
  });

  const reverseStatusMap = Object.fromEntries(
    Object.entries(statusMap).map(([k, v]) => [v, k])
  );

  const handleFilterChange = (key, value) => {
    setReworkBar(false);
    setClearButton(true);

    let finalValue = value;

    if (key === "month") {
      const index = months.indexOf(value) + 1;
      finalValue = index.toString().padStart(2, "0");
    }

    if (key === "status") {
      finalValue = reverseStatusMap[value] || value;
    }
    setFilters(prev => ({
      ...prev,
      [key]: finalValue
    }));
  };

  const handleYearChange = (value) => {
    setYear(value);
    setFilters(prev => ({
      ...prev,
      year: value
    }));
  };

  const calledRef = useRef(false);

  useEffect(() => {
    fetchDashboard1();
  }, [filters]);

  useEffect(() => {
    fetchPartcodeList();
  }, []);

  const fetchPartcodeList = () => {
    fetchPartcodeDasboard()
      .then((response) => {
        const data = response.data;
        setPartcodes(data.partcodes || []);
        setProductnames(data.productnames || []);
        setBoardserialnumbers(data.boardserialnumbers || []);
        setTypes(data.types || []);
        const formattedStatuses = (data.recordstatuses || []).map(
          code => statusMap[code] || code
        );
        setRecordstatuses(formattedStatuses);
        setReworkerNames(data.reworkernames || []);
      })
      .catch((error) => { });
  };

  const fetchDashboard1 = async () => {
    try {
      const response = await fetchReworkDashboard(filters);
      const data = response.data.data || {};

      if (!reworkBar) {
        setTotalSummary(data.totalSummary || {});
      }
      setWeeklyData(data.totalWeeklySummary || []);
      setTypeSummary(data.typeSummary || []);
      setTotalPartcode(data.partcodeList || []);
      setTotalReworkQty(data.ReworkerList || []);
      setProductSummary(data.productNameList || []);
      

    } catch (error) {
      setTotalSummary({});
      setTypeSummary([]);
    }
  };

  useEffect(() => {
    if (year) {
      const weekList = Array.from({ length: 52 }, (_, i) => `Week ${i + 1}`);
      setWeeks(weekList);
    } else {
      setWeeks([]);
    }
  }, [year]);

  const chartData = {
    labels: totalSummary.map(item => `PO${item.month}`),
    datasets: [
      {
        label: 'Total boards',
        data: totalSummary.map(item => item.totalBoards),
        backgroundColor: rsdVGradient(RSD.green),
        borderRadius: 6,
        borderSkipped: false,
        barPercentage: 0.82,
        categoryPercentage: 0.62,
      },
      {
        label: 'Total picked qty',
        data: totalSummary.map(item => item.totalPickedQty),
        backgroundColor: rsdVGradient(RSD.blue),
        borderRadius: 6,
        borderSkipped: false,
        barPercentage: 0.82,
        categoryPercentage: 0.62,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    onClick: (event, elements) => {
      setReworkBar(true);
      setClearButton(true);
      if (elements.length > 0) {
        const index = elements[0].index;
        const clickedLabel = chartData.labels[index];
        const monthNumber = clickedLabel.replace('PO', '').padStart(2, '0');
        setWeekResetKey(prev => prev + 1);
        setFilters(prev => ({
          ...prev,
          month: monthNumber,
          week: ""
        }));
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...rsdTooltip,
        callbacks: {
          label: ctx => ctx.parsed.y,
        },
      },
      datalabels: {
        color: 'White',              // ← changed to black
        anchor: 'center',
        align: 'center',
        font: { weight: 'bold', size: 11 },
        formatter: value => value >= 1000 ? (value / 1000).toFixed(1) + ' K' : value,
        rotation: -90,
      },
    },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { ...rsdTicks, font: { size: 12, weight: '700' } } },
      y: { grid: { color: RSD.grid }, border: { display: false }, ticks: rsdTicks },
    },
  };


   const weekchartData = {
  labels: weeklyData.map(item => `W${item.week}`),  // ← changed from item.month to item.week
  datasets: [
    {
      label: 'Total boards',
      data: weeklyData.map(item => item.totalBoards),
      backgroundColor: rsdVGradient(RSD.teal),
      borderRadius: 4,
      borderSkipped: false,
      barPercentage: 0.82,
      categoryPercentage: 0.62,
    },
    {
      label: 'Total picked qty',
      data: weeklyData.map(item => item.totalPickedQty),
      backgroundColor: rsdVGradient(RSD.magenta),
      borderRadius: 4,
      borderSkipped: false,
      barPercentage: 0.82,
      categoryPercentage: 0.62,
    },
  ],
};

  const weekchartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    // onClick: (event, elements) => {
    //   setReworkBar(true);
    //   setClearButton(true);
    //   if (elements.length > 0) {
    //     const index = elements[0].index;
    //     const clickedLabel = weekchartData.labels[index];
    //     const monthNumber = clickedLabel.replace('PO', '').padStart(2, '0');
    //     setWeekResetKey(prev => prev + 1);
    //     setFilters(prev => ({
    //       ...prev,
    //       month: monthNumber,
    //       week: ""
    //     }));
    //   }
    // },
    onClick: (event, elements) => {
  setReworkBar(true);
  setClearButton(true);
  if (elements.length > 0) {
    const index = elements[0].index;
    const clickedLabel = weekchartData.labels[index]; // e.g. "W3"
    const weekNumber = parseInt(clickedLabel.replace('W', ''));  // ← extract week number
    setFilters(prev => ({
      ...prev,
      week: weekNumber
    }));
  }
},
    plugins: {
      legend: { display: false },
      tooltip: {
        ...rsdTooltip,
        callbacks: {
          label: ctx => ctx.parsed.y,
        },
      },
      datalabels: {
        color: 'white',              // ← changed to black
        anchor: 'center',
        align: 'center',
        font: { weight: 'bold', size: 11 },
        formatter: value => value >= 1000 ? (value / 1000).toFixed(1) + ' K' : value,
        rotation: -90,
      },
    },
    // scales: {
    //   x: { grid: { display: false }, ticks: { color: 'black' } },   // ← black
    //   y: { grid: { color: 'rgba(0,0,0,0.07)' }, ticks: { color: 'black' } },  // ← black
    // },
    scales: {
  x: { grid: { display: false }, border: { display: false }, ticks: { ...rsdTicks, font: { size: 11, weight: '700' } } },
  y: {
    grid: { color: RSD.grid },
    border: { display: false },
    ticks: {
      ...rsdTicks,
      // ✅ ADD THIS
      callback: value => value >= 1000 ? (value / 1000).toFixed(1) + ' K' : value,
    },
  },
},
  };

  const sortedPartcode = [...totalPartcode].sort((a, b) => b.partcodePickedQty - a.partcodePickedQty);

  const partcodeChartData = {
    labels: sortedPartcode.map(p => p.partcode),
    datasets: [
      {
        label: 'Picked Qty',
        data: sortedPartcode.map(p => p.partcodePickedQty),
        backgroundColor: rsdHGradient(RSD.cyan),
        borderRadius: 20,
        borderSkipped: false,
        barPercentage: 0.62,
        categoryPercentage: 0.9,
        maxBarThickness: 18,
      },
    ],
  };

  const partcodeChartOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...rsdTooltip,
        callbacks: {
          label: ctx => ` ${ctx.parsed.x.toLocaleString()}`,
        },
      },
      datalabels: {
        color: RSD.navy,
        anchor: 'end',
        align: 'end',
        offset: 6,
        font: { size: 12, weight: 'bold' },
        formatter: value => value >= 1000000
          ? (value / 1000000).toFixed(1) + 'M'
          : value >= 1000
            ? (value / 1000).toFixed(1) + ' K'
            : value,
        clip: false,
      },
    },
    scales: {
      x: {
        display: false,
        grid: { display: false },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: RSD.navy,
          font: { size: 12, weight: '600' },
        },
      },
    },
    layout: {
      padding: { right: 56 },
    },
  };

  const sortedRework = [...totalReworkerQty].sort((a, b) => b.reworkerPickedQty - a.reworkerPickedQty);

  const reworkerChartData = {
    labels: sortedRework.map(p => p.reworkername),
    datasets: [
      {
        label: 'Picked Qty',
        data: sortedRework.map(p => p.reworkerPickedQty),
        backgroundColor: rsdHGradient(RSD.purple),
        borderRadius: 20,
        borderSkipped: false,
        barPercentage: 0.62,
        categoryPercentage: 0.9,
        maxBarThickness: 18,
      },
    ],
  };

  const reworkerChartOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...rsdTooltip,
        callbacks: {
          label: ctx => ` ${ctx.parsed.x.toLocaleString()}`,
        },
      },
      datalabels: {
        color: RSD.navy,
        anchor: 'end',
        align: 'end',
        offset: 6,
        font: { size: 12, weight: 'bold' },
        formatter: value => value >= 1000000
          ? (value / 1000000).toFixed(1) + 'M'
          : value >= 1000
            ? (value / 1000).toFixed(1) + 'K'
            : value,
        clip: false,
      },
    },
    scales: {
      x: {
        display: false,
        grid: { display: false },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: RSD.navy,
          font: { size: 12, weight: '600' },
        },
      },
    },
    layout: {
      padding: { right: 56 },
    },
  };

  const sortedProduct = [...totalProductSummary].sort((a, b) => b.productPickedQty - a.productPickedQty);

  const productChartData = {
    labels: sortedProduct.map(p => p.productname),
    datasets: [
      {
        label: 'Picked Qty',
        data: sortedProduct.map(p => p.productPickedQty),
        backgroundColor: rsdHGradient(RSD.lime),
        borderRadius: 20,
        borderSkipped: false,
        barPercentage: 0.62,
        categoryPercentage: 0.9,
        maxBarThickness: 18,
      },
    ],
  };

  const productChartOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...rsdTooltip,
        callbacks: {
          label: ctx => ` ${ctx.parsed.x.toLocaleString()}`,
        },
      },
      datalabels: {
        color: RSD.navy,
        anchor: 'end',
        align: 'end',
        offset: 6,
        font: { size: 12, weight: 'bold' },
        formatter: value => value >= 1000000
          ? (value / 1000000).toFixed(1) + 'M'
          : value >= 1000
            ? (value / 1000).toFixed(1) + ' K'
            : value,
        clip: false,
      },
    },
    scales: {
      x: {
        display: false,
        grid: { display: false },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: RSD.navy,
          font: { size: 12, weight: '600' },
        },
      },
    },
    layout: {
      padding: { right: 56 },
    },
  };

  const formClear = () => {
    setFilters({
      partcode: "",
      productname: "",
      boardserialnumber: "",
      type: "",
      reworker: "",
      status: "",
      year: currentYear,
      month: "",
      week: "" ,
      startDate: "", endDate: ""  
    });
    setYear(currentYear);
    setMonth("");
    setResetKey(prev => prev + 1);
    setWeekResetKey(prev => prev + 1);
    setClearButton(false);
  };


  
  // funnel display order: largest qty on top (index i still points at the original typeSummary row)
  // ---- weekly chart: horizontal scroll (UI only) ----
  // 17 week groups fill the visible width; more weeks widen the plot and scroll.
  // The Y-axis is drawn by a narrow copy of the same chart in a sticky column, so it stays fixed.
  const RSD_WEEKS_VISIBLE = 17;
  const RSD_WEEK_AXIS_W = 58;            // px, width of the fixed Y-axis column
  const rsdWeekCount = weekchartData.labels.length;
  const rsdWeekXAxisH = (scale) => { scale.height = 28; };   // same x-axis height in both charts → same y scale
  const rsdWeekMainOptions = {
    ...weekchartOptions,
    scales: {
      x: {
        ...weekchartOptions.scales.x,
        ticks: { ...weekchartOptions.scales.x.ticks, maxRotation: 0 },
        afterFit: rsdWeekXAxisH,
      },
      y: {
        ...weekchartOptions.scales.y,
        ticks: { ...weekchartOptions.scales.y.ticks, display: false },
        afterFit: (scale) => { scale.width = 0; },
      },
    },
  };
  const rsdWeekAxisData = {
    labels: weekchartData.labels,
    datasets: weekchartData.datasets.map(d => ({ ...d, backgroundColor: 'transparent' })),
  };
  const rsdWeekAxisOptions = {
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
        ...weekchartOptions.scales.x,
        grid: { display: false },
        ticks: { ...weekchartOptions.scales.x.ticks, color: 'transparent', maxRotation: 0 },
        afterFit: rsdWeekXAxisH,
      },
      y: {
        ...weekchartOptions.scales.y,
        grid: { display: false },
        afterFit: (scale) => { scale.width = RSD_WEEK_AXIS_W; },
      },
    },
  };

  const rsdFunnelRows = typeSummary
    .map((t, i) => ({ t, i }))
    .sort((a, b) => Number(b.t.typePickedQty ?? 0) - Number(a.t.typePickedQty ?? 0));

  return (
    <div className="rsd-wrap">
      {/* ---------- Header: Nokia logo · divider · icon · title / subtitle · date ---------- */}
      <div className="rsd-topbar">
        <div className="rsd-brand">
          <div className="rsd-brand-logo-wrap">
            <img className="rsd-brand-logo" src={nokiaLogo} alt="Nokia" />
          </div>
          <span className="rsd-brand-divider" aria-hidden="true" />
          <span className="rsd-brand-icon" aria-hidden="true">
            <ChartNoAxesColumnIncreasing size={34} strokeWidth={2.2} />
          </span>
          <div className="rsd-brand-text">
            <h1 className="rsd-page-title">Reworker Summary Dashboard</h1>
            <p className="rsd-page-sub">Rework Performance Overview &amp; Insights</p>
          </div>
        </div>
        <span className="rsd-date-pill">
          <CalendarDays size={18} strokeWidth={2.2} />
          {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
        </span>
      </div>

      {/* ---------- Filter bar (existing filters + handlers, restyled as chips) ---------- */}
      <div className='rsd-filter-bar' key={resetKey}>
        <RsdFilterChip icon={Cpu} allText="All Partcodes">
          <ReworkerSummaryTextfiled label="Partcode" options={partcodes}
            onChange={(v) => handleFilterChange("partcode", v)} />
        </RsdFilterChip>

        <RsdFilterChip icon={Box} allText="All Products">
          <ReworkerSummaryTextfiled label="Product Name" options={productnames}
            onChange={(v) => handleFilterChange("productname", v)} />
        </RsdFilterChip>

        <RsdFilterChip icon={Barcode} allText="All Serial Numbers">
          <ReworkerSummaryTextfiled label="Board Serial Number" options={boardserialnumbers}
            onChange={(v) => handleFilterChange("boardserialnumber", v)} />
        </RsdFilterChip>

        <RsdFilterChip icon={Layers} allText={filters.type || "All Types"}>
          <ReworkerSummaryTextfiled label="Reworker Type" options={types}
            onChange={(v) => handleFilterChange("type", v)} />
        </RsdFilterChip>

        <RsdFilterChip icon={Users} allText="All Reworkers">
          <ReworkerSummaryTextfiled label="Reworker" options={reworkernames}
            onChange={(v) => handleFilterChange("reworkname", v)} />
        </RsdFilterChip>

        <RsdFilterChip icon={CircleCheck} allText={statusMap[filters.status] || "All"}>
          <ReworkerSummaryTextfiled label="Status" options={recordstatuses}
            onChange={(v) => handleFilterChange("status", v)} />
        </RsdFilterChip>

        <RsdFilterChip icon={Calendar} allText={filters.year || "All Years"}>
          <ReworkerSummaryTextfiled label="Year" options={years}
            onChange={(v) => {
              setYear(v);
              handleFilterChange("year", v);
              setFilters(prev => ({
                ...prev,
                year: v,
                startDate: "",   // ← clear date range when year selected
                endDate: ""
              }));
            }}
          />
        </RsdFilterChip>

        <RsdFilterChip icon={CalendarDays} allText={months[parseInt(filters.month, 10) - 1] || "All Months"}>
          <ReworkerSummaryTextfiled label="Month" options={months}
            onChange={(v) => {
              setMonth(v);
              handleFilterChange("month", v);
            }}
          />
        </RsdFilterChip>

        <RsdFilterChip icon={CalendarRange} allText={filters.week ? `Week ${filters.week}` : "All Weeks"}>
          <ReworkerSummaryTextfiled
            key={weekResetKey}
            label="Week"
            options={weeks}
            onChange={(v) => {
              const weekNumber = parseInt(v.replace("Week ", ""));
              handleFilterChange("week", weekNumber);
            }}
          />
        </RsdFilterChip>

        <div className="rsd-fchip rsd-fchip-date">
          <span className="rsd-fchip-icon"><CalendarDays size={20} strokeWidth={2.2} /></span>
          <div className="rsd-fchip-body">
            <label className="rsd-fchip-label">Start Date</label>
            <input
              type="date"
              className="rsd-date-input"
              value={filters.startDate}
              onChange={e => {
                setClearButton(true);
                setFilters(prev => ({
                  ...prev,
                  startDate: e.target.value,
                  year: "",      // ← clear year when date range selected
                  month: "",
                  week: ""
                }));
              }}
            />
          </div>
        </div>

        <div className="rsd-fchip rsd-fchip-date">
          <span className="rsd-fchip-icon"><CalendarDays size={20} strokeWidth={2.2} /></span>
          <div className="rsd-fchip-body">
            <label className="rsd-fchip-label">End Date</label>
            <input
              type="date"
              className="rsd-date-input"
              value={filters.endDate}
              onChange={e => {
                setClearButton(true);
                setFilters(prev => ({
                  ...prev,
                  endDate: e.target.value,
                  year: "",      // ← clear year when date range selected
                  month: "",
                  week: ""
                }));
              }}
            />
          </div>
        </div>

        <div className="rsd-filter-btns">
          {/* Apply → re-runs the existing dashboard fetch with the current filters */}
          <button type="button" className="rsd-btn-apply" onClick={() => fetchDashboard1()}>
            <Search size={18} strokeWidth={2.4} /> Apply
          </button>
          {/* Reset → existing formClear handler (previously the "Clear" button) */}
          <button type="button" className={`rsd-btn-reset${clearButton ? ' is-active' : ''}`} onClick={formClear}>
            <RotateCcw size={17} strokeWidth={2.4} /> Reset
          </button>
        </div>
      </div>

      {/* ---------- Row 1: two column charts ---------- */}
      <div className='rsd-grid rsd-grid-2'>
        <section className="rsd-card">
          <header className="rsd-card-band">
            <ChartColumn size={18} strokeWidth={2.6} />
            <span>Rework Qty by Rework Type</span>
          </header>
          <div className="rsd-card-body">
            <div className="rsd-legend">
              <span className="rsd-legend-item">
                <i style={{ background: RSD.green[0] }} />
                Rework Qty
              </span>
              <span className="rsd-legend-item">
                <i style={{ background: RSD.blue[0] }} />
                Component Changed Qty
              </span>
            </div>
            <div className="rsd-chart-box">
              <Bar data={chartData} options={chartOptions} />
            </div>
          </div>
        </section>

        <section className="rsd-card">
          <header className="rsd-card-band">
            <ChartColumn size={18} strokeWidth={2.6} />
            <span>Rework Qty by Rework Type</span>
          </header>
          <div className="rsd-card-body">
            <div className="rsd-legend">
              <span className="rsd-legend-item">
                <i style={{ background: RSD.teal[0] }} />
                Module Qty
              </span>
              <span className="rsd-legend-item">
                <i style={{ background: RSD.magenta[0] }} />
                Component Changed Qty
              </span>
            </div>
            <div className="rsd-chart-box rsd-xscroll">
              <div
                className="rsd-xscroll-track"
                style={{ '--rsd-weeks': rsdWeekCount, '--rsd-weeks-visible': RSD_WEEKS_VISIBLE, '--rsd-axis-w': `${RSD_WEEK_AXIS_W}px` }}
              >
                <div className="rsd-xscroll-axis" aria-hidden="true">
                  <Bar data={rsdWeekAxisData} options={rsdWeekAxisOptions} />
                </div>
                <div className="rsd-xscroll-plot">
                  <Bar data={weekchartData} options={rsdWeekMainOptions} />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ---------- Row 2: three horizontal bar charts ---------- */}
      <div className='rsd-grid rsd-grid-3'>
        <section className="rsd-card rsd-card-plain">
          <header className="rsd-card-head">
            <span className="rsd-card-tile rsd-tile-cyan"><ChartColumn size={20} strokeWidth={2.4} /></span>
            <h3>Rework Qty by Partcode</h3>
            <EllipsisVertical className="rsd-card-kebab" size={18} strokeWidth={2.6} aria-hidden="true" />
          </header>
          <div className="rsd-hbar-scroll rsd-scroll-cyan">
            <div style={{
              position: 'relative',
              height: '100%',
              minHeight: `${Math.max(totalPartcode.length * 34, 150)}px`,
            }}>
              <Bar data={partcodeChartData} options={partcodeChartOptions} />
            </div>
          </div>
        </section>

        <section className="rsd-card rsd-card-plain">
          <header className="rsd-card-head">
            <span className="rsd-card-tile rsd-tile-purple"><ChartBarDecreasing size={20} strokeWidth={2.4} /></span>
            <h3>Rework Qty by Reworker</h3>
            <EllipsisVertical className="rsd-card-kebab" size={18} strokeWidth={2.6} aria-hidden="true" />
          </header>
          <div className="rsd-hbar-scroll rsd-scroll-purple">
            <div style={{
              position: 'relative',
              height: '100%',
              minHeight: `${Math.max(totalReworkerQty.length * 34, 150)}px`,
            }}>
              <Bar data={reworkerChartData} options={reworkerChartOptions} />
            </div>
          </div>
        </section>

        <section className="rsd-card rsd-card-plain">
          <header className="rsd-card-head">
            <span className="rsd-card-tile rsd-tile-lime"><ChartColumnIncreasing size={20} strokeWidth={2.4} /></span>
            <h3>Rework Qty by Product</h3>
            <EllipsisVertical className="rsd-card-kebab" size={18} strokeWidth={2.6} aria-hidden="true" />
          </header>
          <div className="rsd-hbar-scroll rsd-scroll-lime">
            <div style={{
              position: 'relative',
              height: '100%',
              minHeight: `${Math.max(totalProductSummary.length * 34, 150)}px`,
            }}>
              <Bar data={productChartData} options={productChartOptions} />
            </div>
          </div>
        </section>
      </div>

      {/* ---------- Row 3: funnel (same data + drill-down as the former doughnut) ---------- */}
      <div className='rsd-grid rsd-grid-funnel'>
        <section className="rsd-card rsd-card-plain">
          <header className="rsd-card-head">
            <span className="rsd-card-tile rsd-tile-blue"><Funnel size={20} strokeWidth={2.4} /></span>
            <h3>Rework Qty by Reworker Type</h3>
          </header>
          <div className="rsd-funnel-body">
            {/* Inverted funnel: widths step down by rank (widest on top), so the shape is always a funnel
                whatever the values are; the numbers and % come straight from typeSummary. */}
            <div className="rsd-funnel-chart">
              {rsdFunnelRows.map((row, k) => {
                const t = row.t;
                const n = rsdFunnelRows.length;
                const wTop = 100 - (100 - RSD_FUNNEL_MIN_W) * (k / n);
                const wBottom = 100 - (100 - RSD_FUNNEL_MIN_W) * ((k + 1) / n);
                const pct1 = t.percentage != null ? t.percentage.toFixed(1) : '0.0';
                const pct2 = t.percentage != null ? t.percentage.toFixed(2) : '0.00';
                const c = RSD_FUNNEL_COLORS[k % RSD_FUNNEL_COLORS.length];
                return (
                  <div
                    key={`${t.type}-${row.i}`}
                    className="rsd-funnel-seg"
                    title={`${t.type}: ${t.typePickedQty} (${pct2}%)`}
                    style={{
                      background: `linear-gradient(90deg, ${c.from}, ${c.to})`,
                      color: c.text,
                      clipPath: `polygon(${(100 - wTop) / 2}% 0, ${(100 + wTop) / 2}% 0, ${(100 + wBottom) / 2}% 100%, ${(100 - wBottom) / 2}% 100%)`,
                    }}
                    onClick={() => {
                      setReworkBar(true);
                      setClearButton(true);
                      const index = row.i;
                      const clickedType = typeSummary[index].type;
                      setWeekResetKey(prev => prev + 1);
                      setFilters(prev => ({
                        ...prev,
                        type: clickedType,
                        week: ""
                      }));
                    }}
                  >
                    <span>{Number(t.typePickedQty ?? 0).toLocaleString()} ({pct1}%)</span>
                  </div>
                );
              })}
            </div>
            <ul className="rsd-funnel-legend">
              {rsdFunnelRows.map((row, k) => (
                <li key={`${row.t.type}-${row.i}`}>
                  <i style={{ background: RSD_FUNNEL_COLORS[k % RSD_FUNNEL_COLORS.length].from }} />
                  <div>
                    <strong>{row.t.type}</strong>
                    <span>
                      {Number(row.t.typePickedQty ?? 0).toLocaleString()} ({row.t.percentage != null ? row.t.percentage.toFixed(1) : '0.0'}%)
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
};

export default ReworkerSummaryDashboard;