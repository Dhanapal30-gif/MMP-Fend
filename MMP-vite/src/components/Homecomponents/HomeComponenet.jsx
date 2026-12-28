import React, { useState, useEffect, useMemo } from 'react';
import { getHomeCard } from '../../Services/Services';
import * as XLSX from 'xlsx';

// ---- UI only: Nokia redesign (icons + page styles) ----
import {
  House, CalendarDays, Boxes, TriangleAlert, Download, Upload, List,
} from 'lucide-react';
import './HomeComponent.css';

/* Open-box illustration for the empty state (colour comes from the card theme) */
const EmptyBox = ({ dark, light, id }) => (
  <svg className="hm-empty-art" viewBox="0 0 120 112" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-l`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={light} stopOpacity="0.55" />
        <stop offset="1" stopColor={dark} stopOpacity="0.85" />
      </linearGradient>
      <linearGradient id={`${id}-r`} x1="1" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={light} stopOpacity="0.35" />
        <stop offset="1" stopColor={dark} stopOpacity="0.65" />
      </linearGradient>
    </defs>
    <g stroke={dark} strokeWidth="3" strokeLinecap="round">
      <line x1="60" y1="6" x2="60" y2="20" />
      <line x1="36" y1="16" x2="44" y2="26" />
      <line x1="84" y1="16" x2="76" y2="26" />
    </g>
    <g stroke={dark} strokeWidth="2.2" strokeLinejoin="round">
      {/* inside of the box */}
      <polygon points="22,54 60,38 98,54 60,70" fill={light} fillOpacity="0.25" />
      {/* back flaps */}
      <polygon points="22,54 60,38 50,28 12,44" fill={`url(#${id}-r)`} />
      <polygon points="60,38 98,54 108,44 70,28" fill={`url(#${id}-l)`} />
      {/* body */}
      <polygon points="22,54 60,70 60,106 22,90" fill={`url(#${id}-l)`} />
      <polygon points="60,70 98,54 98,90 60,106" fill={`url(#${id}-r)`} />
      {/* front flaps */}
      <polygon points="22,54 60,70 50,80 12,64" fill={light} fillOpacity="0.6" />
      <polygon points="60,70 98,54 108,64 70,80" fill={light} fillOpacity="0.45" />
    </g>
  </svg>
);

const HomeComponent = () => {

  const [totalSummary,      setTotalSummary]      = useState({ totalStockCount: 0, totalStockValue: 0 });
  const [outOfStockList,    setOutOfStockList]    = useState([]);
  const [todayReceivedList, setTodayReceivedList] = useState([]);
  const [todayIssuedList,   setTodayIssuedList]   = useState([]);
  // true from the first render, so the empty state is shown only after the API has answered
  const [loading,           setLoading]           = useState(true);
  const [loadError,         setLoadError]         = useState(false);

  const fetchHomeCardData = () => {
    setLoading(true);
    setLoadError(false);
    getHomeCard()
      .then((response) => {
        const data = response.data.data;
        setTotalSummary(data.totalSummary || { totalStockCount: 0, totalStockValue: 0 });
        setOutOfStockList((data.outOfStockList || []).filter(Boolean));
        setTodayReceivedList(data.todayReceivedList || []);
        setTodayIssuedList(data.todayIssuedList || []);
      })
      .catch((error) => {
        console.error("Error fetching home card data:", error);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  };

  // single call on load: it returns the KPI values and all three lists
  useEffect(() => { fetchHomeCardData(); }, []);

  const today = useMemo(() => new Date(), []);
  const todayLabel = today.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  /* ── Export a list to Excel ── */
  const exportToExcel = (rows, sheetName, fileName) => {
    if (!rows.length) return;
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${fileName}_${today.toISOString().slice(0, 10)}.xlsx`);
  };

  const exportOutOfStock = () => exportToExcel(
    outOfStockList.map((item, i) => ({ 'S.No': i + 1, 'Partcode & Description': item })),
    'Out Of Stock', 'Out_Of_Stock_Partcodes'
  );
  const exportReceived = () => exportToExcel(
    todayReceivedList.map((item, i) => ({ 'S.No': i + 1, Partcode: item.partcode, Technology: item.technology || '' })),
    'Received', 'Last_7_Days_Received_Partcodes'
  );
  const exportIssued = () => exportToExcel(
    todayIssuedList.map((item, i) => ({ 'S.No': i + 1, Partcode: item })),
    'Issued', 'Today_Issued_Partcodes'
  );

  /* ── Table card renderer (shown by default — no KPI click needed) ── */
  const renderTableCard = ({ theme, icon: Icon, title, columns, list, renderCells, onExport, emptyText, art }) => (
    <section className={`hm-tcard hm-tcard--${theme}`}>
      <header className="hm-tcard-head">
        <Icon className="hm-tcard-icon" size={22} strokeWidth={2.2} aria-hidden="true" />
        <h2 className="hm-tcard-title">{title}</h2>
        <button
          type="button"
          className="hm-export-btn"
          onClick={onExport}
          disabled={loading || list.length === 0}
          title={list.length === 0 ? 'No records to export' : 'Export to Excel'}
        >
          <Download size={15} strokeWidth={2.4} aria-hidden="true" />
          Export
        </button>
      </header>

      <div className="hm-tcard-body">
        {loading ? (
          <div className="hm-state">
            <span className="hm-spinner" aria-hidden="true" />
            <span className="hm-state-sub">Loading…</span>
          </div>
        ) : loadError ? (
          <div className="hm-state">
            <strong className="hm-state-title">Unable to load data</strong>
            <button type="button" className="hm-retry-btn" onClick={fetchHomeCardData}>Retry</button>
          </div>
        ) : list.length === 0 ? (
          <div className="hm-state hm-state--empty">
            <EmptyBox {...art} />
            <strong className="hm-state-title">No data available</strong>
            <span className="hm-state-sub">{emptyText}</span>
          </div>
        ) : (
          <div className="hm-table-scroll">
            <table className="hm-table">
              <thead>
                <tr>
                  <th className="hm-col-sno">#</th>
                  {columns.map((c) => <th key={c}>{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {list.map((item, index) => (
                  <tr key={index}>
                    <td className="hm-col-sno"><span className="hm-sno">{index + 1}</span></td>
                    {renderCells(item)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );

  const kpiValue = (v) => (loading ? '—' : v);

  return (
    <div className="hm-wrap">

      {/* ---------- Header: home icon · divider · title / subtitle · date ---------- */}
      <div className="hm-topbar">
        <div className="hm-brand">
          <span className="hm-brand-icon" aria-hidden="true">
            <House size={26} strokeWidth={2.2} />
          </span>
          <span className="hm-brand-divider" aria-hidden="true" />
          <div className="hm-brand-text">
            <h1 className="hm-page-title">MMP Home Dashboard</h1>
            <p className="hm-page-sub">Inventory Overview &amp; Quick Insights</p>
          </div>
        </div>
        <span className="hm-date-pill">
          <CalendarDays size={18} strokeWidth={2.2} />
          {todayLabel}
        </span>
      </div>

      {/* ---------- KPI cards ---------- */}
      <div className="hm-kpis">
        <div className="hm-kpi hm-kpi--blue">
          <span className="hm-kpi-icon"><Boxes size={30} strokeWidth={1.9} /></span>
          <div className="hm-kpi-text">
            <span className="hm-kpi-label">Total Stock Partcode</span>
            <span className="hm-kpi-value">
              {kpiValue(Number(totalSummary.totalStockCount).toLocaleString('en-IN'))}
            </span>
          </div>
        </div>

        <div className="hm-kpi hm-kpi--teal">
          <span className="hm-kpi-icon"><TriangleAlert size={30} strokeWidth={1.9} /></span>
          <div className="hm-kpi-text">
            <span className="hm-kpi-label">Out Of Stock Parts</span>
            <span className="hm-kpi-value">{kpiValue(outOfStockList.length.toLocaleString('en-IN'))}</span>
          </div>
        </div>

        <div className="hm-kpi hm-kpi--orange">
          <span className="hm-kpi-icon"><Download size={30} strokeWidth={1.9} /></span>
          <div className="hm-kpi-text">
            <span className="hm-kpi-label">Received Parts</span>
            <span className="hm-kpi-value">{kpiValue(todayReceivedList.length.toLocaleString('en-IN'))}</span>
          </div>
        </div>

        <div className="hm-kpi hm-kpi--purple">
          <span className="hm-kpi-icon"><Upload size={30} strokeWidth={1.9} /></span>
          <div className="hm-kpi-text">
            <span className="hm-kpi-label">Issued Parts</span>
            <span className="hm-kpi-value">{kpiValue(todayIssuedList.length.toLocaleString('en-IN'))}</span>
          </div>
        </div>
      </div>

      {/* ---------- Tables: visible by default ---------- */}
      <div className="hm-tables">
        {renderTableCard({
          theme: 'blue',
          icon: List,
          title: loading ? 'Out Of Stock Partcodes' : `Out Of Stock Partcodes (${outOfStockList.length})`,
          columns: ['Partcode & Description'],
          list: outOfStockList,
          renderCells: (item) => <td className="hm-cell-text" title={item}>{item}</td>,
          onExport: exportOutOfStock,
          emptyText: '0 out of stock partcodes',
          art: { id: 'hm-box-blue', dark: '#1D4ED8', light: '#60A5FA' },
        })}

        {renderTableCard({
          theme: 'green',
          icon: Download,
          title: 'Last 7-Days Received Partcodes',
          columns: ['Partcode', 'Technology'],
          list: todayReceivedList,
          renderCells: (item) => (
            <>
              <td className="hm-cell-text" title={item.partcode}>{item.partcode}</td>
              <td className="hm-cell-text" title={item.technology || ''}>{item.technology || '—'}</td>
            </>
          ),
          onExport: exportReceived,
          emptyText: '0 partcodes received in last 7 days',
          art: { id: 'hm-box-green', dark: '#0E9F6E', light: '#34D399' },
        })}

        {renderTableCard({
          theme: 'purple',
          icon: Upload,
          title: 'Today Issued Partcodes',
          columns: ['Partcode'],
          list: todayIssuedList,
          renderCells: (item) => <td className="hm-cell-text" title={item}>{item}</td>,
          onExport: exportIssued,
          emptyText: '0 partcodes issued today',
          art: { id: 'hm-box-purple', dark: '#6D28D9', light: '#A78BFA' },
        })}
      </div>

    </div>
  );
};

export default HomeComponent;
