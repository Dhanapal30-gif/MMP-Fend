import React, { useState, useEffect } from 'react';
import { fetchReworkShiftDashboardList, fetchReworkShiftDropdown } from '../../Services/Services_09';
import * as XLSX from 'xlsx';

// ---- UI only: Nokia redesign (icons, logo, page styles) ----
import {
  Layers, Box, CalendarDays, ChevronDown, RotateCcw, Download,
  Sun, Moon, Settings, Loader2, ClipboardList
} from 'lucide-react';
import nokiaLogo from '../../assets/Nokia-Logo.png';
import './ReworkShiftDashbaord.css';

const SHIFT_THEME = {
  A: { accent: '#0f6cbd', light: '#e8f3fc', badge: '#cce3f6', text: '#063a6e', grad: 'linear-gradient(135deg,#0f6cbd 0%,#0a4a8c 100%)' },
  B: { accent: '#107c10', light: '#e8f5e8', badge: '#c6e8c6', text: '#064706', grad: 'linear-gradient(135deg,#107c10 0%,#084808 100%)' },
  C: { accent: '#8a2be2', light: '#f3eafc', badge: '#ddc8f8', text: '#4a0e8f', grad: 'linear-gradient(135deg,#8a2be2 0%,#5a0d9e 100%)' },
};

// UI only: card icon per shift (A = day, B = night, C = gear), same as the Nokia reference
const SHIFT_ICON = { A: Sun, B: Moon, C: Settings };

const downloadExcel = (block) => {
  const { shift, typeColumns, rows, grandTotal } = block;
  const cols   = typeColumns.filter(tc => tc !== '');
  const header = ['Product Name', ...cols, 'Grand Total'];
  const dataRows = rows.map(r => [r.productname, ...cols.map(t => r[t] || 0), r.grandTotal]);
  const gRow   = ['Grand Total', ...cols.map(t => grandTotal[t] || 0), grandTotal.grandTotal];
  const ws = XLSX.utils.aoa_to_sheet([header, ...dataRows, gRow]);
  ws['!cols'] = header.map((_, i) => ({ wch: i === 0 ? 18 : 10 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${shift} Shift`);
  XLSX.writeFile(wb, `Shift_${shift}_Report.xlsx`);
};

const fmt = v => {
  if (!v || v === 0) return null;
  if (v >= 1000000) return (v / 1000000).toFixed(1) + 'M';
  if (v >= 1000)    return (v / 1000).toFixed(1) + 'K';
  return v;
};

/* ── single shift table card ─────────────────────────────────────────────── */
const ShiftTable = ({ block, overallTotal }) => {
  const { shift, rows = [], grandTotal = {} } = block;
  const typeColumns = (block.typeColumns || []).filter(tc => tc !== '');
  const themeKey = SHIFT_THEME[shift?.toUpperCase()] ? shift.toUpperCase() : 'A';
  const ShiftIcon = SHIFT_ICON[themeKey];

  // display only: this shift's share of the rework shown on screen
  const shiftTotal = Number(grandTotal.grandTotal) || 0;
  const pct = overallTotal > 0 ? (shiftTotal / overallTotal) * 100 : 0;
  const pctLabel = `${pct.toFixed(1)}%`;

  return (
    <section className={`rsh-card rsh-shift-${themeKey.toLowerCase()}`}>

      {/* ── header ── */}
      <header className="rsh-card-head">
        <span className="rsh-card-icon" aria-hidden="true">
          <ShiftIcon size={22} strokeWidth={2.2} />
        </span>
        <div className="rsh-card-title">
          <h3>{shift} Shift</h3>
          <p title={`${rows.length} products`}>
            Total Rework: {grandTotal.grandTotal?.toLocaleString()} ({pctLabel})
          </p>
        </div>
        <button
          type="button"
          className="rsh-btn-export"
          onClick={() => downloadExcel(block)}
          title="Download Excel"
        >
          <Download size={15} strokeWidth={2.4} />
          Export
        </button>
      </header>

      {/* ── scrollable table area (sticky header + Grand Total row) ── */}
      <div className="rsh-table-scroll">
        <table className="rsh-table">
          <thead>
            <tr>
              <th className="rsh-col-label">Row Labels</th>
              {typeColumns.map(tc => (
                <th key={tc}>{tc}</th>
              ))}
              <th>Grand Total</th>
            </tr>
          </thead>

          <tbody>
            {rows.map((row, idx) => (
              <tr key={row.productname + idx}>
                <td className="rsh-col-label">{row.productname}</td>
                {typeColumns.map(tc => {
                  const v = row[tc] || 0;
                  const display = fmt(v);
                  return (
                    <td key={tc}>
                      {display
                        ? <span className="rsh-qty">{display}</span>
                        : <span className="rsh-dash">–</span>}
                    </td>
                  );
                })}
                <td className="rsh-col-total">
                  {row.grandTotal?.toLocaleString()}
                </td>
              </tr>
            ))}
            {/* presentation only: absorbs spare height so Grand Total stays at the card bottom */}
            <tr className="rsh-filler" aria-hidden="true">
              <td colSpan={typeColumns.length + 2} />
            </tr>
          </tbody>

          <tfoot>
            <tr>
              <td className="rsh-col-label">Grand Total</td>
              {typeColumns.map(tc => {
                const v = grandTotal[tc] || 0;
                return (
                  <td key={tc}>
                    {v > 0 ? fmt(v) || v : '–'}
                  </td>
                );
              })}
              <td>
                <span className="rsh-total-pill">{grandTotal.grandTotal?.toLocaleString()}</span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ── share progress bar ── */}
      <div className="rsh-progress">
        <div className="rsh-progress-track">
          <div className="rsh-progress-fill" style={{ width: `${Math.min(pct, 100)}%` }} />
        </div>
        <span>{pctLabel}</span>
      </div>
    </section>
  );
};

/* ── main component ──────────────────────────────────────────────────────── */
const ReworkShiftDashboard = () => {
  const [filters, setFilters] = useState({
    productname: '', shift: '', startDate: '', endDate: '',
  });
  const [shiftSummary, setShiftSummary] = useState([]);
  const [productnames, setProductnames] = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [clearBtn,     setClearBtn]     = useState(false);

  useEffect(() => {
    fetchReworkShiftDropdown()
      .then(res => { const d = res.data || {}; setProductnames(d.productnames || []); })
      .catch(() => {});
  }, []);

  useEffect(() => { fetchDashboard(); }, [filters]);

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res  = await fetchReworkShiftDashboardList(filters);
      const data = res.data || {};                        // ✅ no .data.data
      const all  = (data.shiftSummary || [])
        .filter(b => ['A','B','C'].includes(b.shift?.toUpperCase())); // only A B C

      // ensure A → B → C order
      const ordered = ['A','B','C'].map(s =>
        all.find(b => b.shift?.toUpperCase() === s)
      ).filter(Boolean);

      setShiftSummary(ordered);
    } catch { setShiftSummary([]); }
    finally  { setLoading(false); }
  };

  const downloadAll = () => {
    const wb = XLSX.utils.book_new();
    shiftSummary.forEach(block => {
      const cols  = (block.typeColumns || []).filter(tc => tc !== '');
      const hdr   = ['Product Name', ...cols, 'Grand Total'];
      const dRows = (block.rows || []).map(r =>
        [r.productname, ...cols.map(t => r[t] || 0), r.grandTotal]);
      const gRow  = ['Grand Total', ...cols.map(t => block.grandTotal[t] || 0), block.grandTotal.grandTotal];
      const ws    = XLSX.utils.aoa_to_sheet([hdr, ...dRows, gRow]);
      ws['!cols'] = hdr.map((_, i) => ({ wch: i === 0 ? 18 : 10 }));
      XLSX.utils.book_append_sheet(wb, ws, `${block.shift} Shift`);
    });
    XLSX.writeFile(wb, 'Shift_Summary_All.xlsx');
  };

  // display only: total of the shifts on screen, used for each card's percentage
  const rshOverallTotal = shiftSummary.reduce(
    (sum, b) => sum + (Number(b.grandTotal?.grandTotal) || 0), 0
  );

  return (
    <div className="rsh-wrap">

      {/* ---------- Header: Nokia logo · divider · icon · title / subtitle · date ---------- */}
      <div className="rsh-topbar">
        <div className="rsh-brand">
          <div className="rsh-brand-logo-wrap">
            <img className="rsh-brand-logo" src={nokiaLogo} alt="Nokia" />
          </div>
          <span className="rsh-brand-divider" aria-hidden="true" />
          <span className="rsh-brand-icon" aria-hidden="true">
            <Layers size={32} strokeWidth={2} />
          </span>
          <div className="rsh-brand-text">
            <h1 className="rsh-page-title">Rework Shift Type Summary</h1>
            <p className="rsh-page-sub">Rework Distribution by Shift &amp; Process</p>
          </div>
        </div>
        <span className="rsh-date-pill">
          <CalendarDays size={18} strokeWidth={2.2} />
          {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
        </span>
      </div>

      {/* ---------- Filter bar (existing filters + handlers, restyled as chips) ---------- */}
      <div className="rsh-filter-bar">

        {/* Shift dropdown — A B C */}
        <div className="rsh-fchip">
          <span className="rsh-fchip-icon"><Box size={19} strokeWidth={2.1} /></span>
          <label className="rsh-fchip-label" htmlFor="rsh-shift">Shift</label>
          <select
            id="rsh-shift"
            className="rsh-fchip-control"
            value={filters.shift}
            onChange={e => {
              setClearBtn(true);
              setFilters(p => ({ ...p, shift: e.target.value }));
            }}
          >
            <option value="">All Shifts</option>
            <option value="A">A Shift</option>
            <option value="B">B Shift</option>
            <option value="C">C Shift</option>
          </select>
          <span className="rsh-fchip-chev"><ChevronDown size={17} strokeWidth={2.4} /></span>
        </div>

        {/* Product Name */}
        <div className="rsh-fchip">
          <span className="rsh-fchip-icon"><Layers size={19} strokeWidth={2.1} /></span>
          <label className="rsh-fchip-label" htmlFor="rsh-product">Product Name</label>
          <select
            id="rsh-product"
            className="rsh-fchip-control"
            value={filters.productname}
            onChange={e => {
              setClearBtn(true);
              setFilters(p => ({ ...p, productname: e.target.value }));
            }}
          >
            <option value="">All Products</option>
            {productnames.map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <span className="rsh-fchip-chev"><ChevronDown size={17} strokeWidth={2.4} /></span>
        </div>

        {/* Start Date */}
        <div className="rsh-fchip">
          <span className="rsh-fchip-icon"><CalendarDays size={19} strokeWidth={2.1} /></span>
          <label className="rsh-fchip-label" htmlFor="rsh-start">Start Date</label>
          <input
            id="rsh-start"
            type="date"
            className="rsh-fchip-control"
            value={filters.startDate}
            onChange={e => { setClearBtn(true); setFilters(p => ({ ...p, startDate: e.target.value })); }}
          />
          <span className="rsh-fchip-chev"><ChevronDown size={17} strokeWidth={2.4} /></span>
        </div>

        {/* End Date */}
        <div className="rsh-fchip">
          <span className="rsh-fchip-icon"><CalendarDays size={19} strokeWidth={2.1} /></span>
          <label className="rsh-fchip-label" htmlFor="rsh-end">End Date</label>
          <input
            id="rsh-end"
            type="date"
            className="rsh-fchip-control"
            value={filters.endDate}
            onChange={e => { setClearBtn(true); setFilters(p => ({ ...p, endDate: e.target.value })); }}
          />
          <span className="rsh-fchip-chev"><ChevronDown size={17} strokeWidth={2.4} /></span>
        </div>

        {/* Reset → existing clear handler (previously "✕ Clear"), shown under the same condition */}
        {clearBtn && (
          <div className="rsh-filter-btns">
            <button
              type="button"
              className="rsh-btn-reset"
              onClick={() => { setFilters({ productname:'', shift:'', startDate:'', endDate:'' }); setClearBtn(false); }}
            >
              <RotateCcw size={16} strokeWidth={2.4} /> Reset
            </button>
          </div>
        )}

        {shiftSummary.length > 0 && (
          <button type="button" className="rsh-btn-download" onClick={downloadAll}>
            <Download size={17} strokeWidth={2.4} />
            Download All
          </button>
        )}
      </div>

      {/* ---------- three shift cards in a row ---------- */}
      <div className="rsh-grid">
        {loading && (
          <div className="rsh-state">
            <Loader2 size={28} strokeWidth={2.2} className="rsh-spin" />
            Loading shift data…
          </div>
        )}

        {!loading && shiftSummary.length === 0 && (
          <div className="rsh-state">
            <ClipboardList size={30} strokeWidth={2} />
            No data found
            <small>Adjust filters above</small>
          </div>
        )}

        {/* A B C — each takes equal width, scrolls independently */}
        {!loading && shiftSummary.map(block => (
          <ShiftTable key={block.shift} block={block} overallTotal={rshOverallTotal} />
        ))}

        {/* placeholder cards for missing shifts so layout stays 3-col */}
        {!loading && shiftSummary.length > 0 &&
          ['A','B','C']
            .filter(s => !shiftSummary.find(b => b.shift === s))
            .map(s => (
              <div key={s} className={`rsh-card-empty rsh-shift-${s.toLowerCase()}`}>
                {s} Shift — No Data
              </div>
            ))
        }
      </div>
    </div>
  );
};

export default ReworkShiftDashboard;
