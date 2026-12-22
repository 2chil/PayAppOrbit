/* ============================================================
   PayAppOrbit — 100% in-browser pay application suite
   ------------------------------------------------------------
   • Schedule of Values + G702/G703-style pay application
   • Retainage (completed work / stored materials), change orders
   • Monthly rollover and application history
   • Statutory lien waiver generator (12 states) + consensus forms
   • Vector Letter PDF (pdf-lib), Excel workbook (SheetJS), CSV, JSON
   No network requests except same-origin font files when a non-Latin
   script is detected. Nothing is uploaded.
   ============================================================ */
(function () {
  'use strict';

  /* GA4 event helper — Consent Mode v2 default is set in <head>; gtag drops
   * storage (cookieless) until the visitor accepts in the consent banner. */
  function track(name, params) {
    try {
      if (typeof window.rltTrack === 'function') window.rltTrack(name, params || {});
      else if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    } catch (e) { /* analytics must never break the tool */ }
  }

  var PDFLib = window.PDFLib;
  var fontkit = window.fontkit;
  var PDFDocument = PDFLib.PDFDocument;
  var StandardFonts = PDFLib.StandardFonts;
  var rgb = PDFLib.rgb;
  var WAIVER_DATA = window.LIEN_WAIVER_DATA;

  var STORAGE_KEY = 'payapporbit_project_v1';
  var PRO_PROJECTS_KEY = 'payapporbit_projects_v1';
  var PRO_BRAND_KEY = 'payapporbit_brand_v1';

  /* ------------------------------------------------------------------ */
  /*  Small utilities                                                    */
  /* ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  function round2(n) { n = Number(n); if (!isFinite(n)) n = 0; return Math.round((n + Number.EPSILON) * 100) / 100; }
  function num(v) {
    if (v === '' || v === null || v === undefined) return 0;
    var n = Number(String(v).replace(/[$,\s]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function uid() { return 'id' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseISO(iso) {
    if (!iso) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  function toISO(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDays(iso, days) { var d = parseISO(iso) || new Date(); d.setDate(d.getDate() + days); return toISO(d); }
  function addMonths(iso, months) {
    var d = parseISO(iso) || new Date();
    var day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return toISO(d);
  }
  function monthStart(iso) { var d = parseISO(iso) || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-01'; }
  function monthEnd(iso) { var d = parseISO(iso) || new Date(); return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
  function fmtDateShort(iso) { var d = parseISO(iso); if (!d) return '—'; return pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + '/' + d.getFullYear(); }
  function fmtDateLong(iso) { var d = parseISO(iso); if (!d) return '________________'; return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }

  function fmtMoney(v) {
    var n = round2(Number(v) || 0);
    var neg = n < 0;
    var s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (neg ? '-$' : '$') + s;
  }
  function fmtMoneyCsv(v) { return round2(Number(v) || 0).toFixed(2); }
  function fmtPct(r) { return (Math.round((Number(r) || 0) * 1000) / 10).toFixed(1) + '%'; }
  function fmtPctCsv(r) { return (Math.round((Number(r) || 0) * 10000) / 100).toFixed(2) + '%'; }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }
  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }
  function safeFileName(name) {
    var s = String(name || '').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').replace(/^_+|_+$/g, '');
    return s || 'project';
  }

  /* ------------------------------------------------------------------ */
  /*  State                                                              */
  /* ------------------------------------------------------------------ */
  function blankProject() {
    var t = todayISO();
    return {
      name: '', number: '', siteAddress: '', ownerName: '', ownerAddress: '', architectName: '',
      contractDate: '', contractSum: 0, retWorkPct: 10, retStoredPct: 10,
      applicationNo: 1, appDate: t, periodFrom: monthStart(t), periodTo: monthEnd(t),
      prevEarned: 0,
      contractor: { name: '', address: '', license: '', contact: '', phone: '', email: '' }
    };
  }
  function blankWaiver() {
    return {
      state: 'CA', type: 'conditional-progress',
      customer: '', owner: '', property: '', workDesc: '',
      throughDate: '', signDate: todayISO(), amount: 0, retainage: 0,
      autoAmount: true, autoRetainage: true,
      checkMaker: '', checkPayee: '', disputed: 0, lender: '', city: '', county: '',
      signerName: '', signerTitle: ''
    };
  }
  function blankState() {
    return { app: 'PayAppOrbit', version: 1, project: blankProject(), lines: [], coLog: [], history: [], waiver: blankWaiver() };
  }
  function newLine(o) {
    return {
      id: uid(), itemNo: String(o.itemNo || ''), description: String(o.description || ''),
      scheduledValue: num(o.scheduledValue), prevD: num(o.prevD), e: num(o.e), f: num(o.f), coId: o.coId || null
    };
  }

  function normalizeState(raw) {
    var base = blankState();
    if (!raw || typeof raw !== 'object') return base;
    var s = deepClone(raw);
    var src = s.project || {};
    var p = Object.assign({}, base.project, src);
    p.contractor = Object.assign({}, base.project.contractor, src.contractor || {});
    p.contractSum = num(p.contractSum);
    p.retWorkPct = num(p.retWorkPct);
    p.retStoredPct = num(p.retStoredPct);
    p.applicationNo = Math.max(1, Math.floor(num(p.applicationNo) || 1));
    p.prevEarned = num(p.prevEarned);
    s.project = p;
    s.lines = Array.isArray(s.lines) ? s.lines.map(function (l) {
      return {
        id: l.id || uid(), itemNo: String(l.itemNo === null || l.itemNo === undefined ? '' : l.itemNo),
        description: String(l.description || ''), scheduledValue: num(l.scheduledValue),
        prevD: num(l.prevD), e: num(l.e), f: num(l.f), coId: l.coId || null
      };
    }) : [];
    s.coLog = Array.isArray(s.coLog) ? s.coLog.map(function (co) {
      return {
        id: co.id || uid(), number: String(co.number || ''), description: String(co.description || ''),
        amount: num(co.amount), date: co.date || '', status: co.status === 'pending' ? 'pending' : 'approved'
      };
    }) : [];
    s.history = Array.isArray(s.history) ? s.history : [];
    s.waiver = Object.assign({}, base.waiver, s.waiver || {});
    s.waiver.amount = num(s.waiver.amount);
    s.waiver.retainage = num(s.waiver.retainage);
    s.waiver.disputed = num(s.waiver.disputed);
    s.waiver.autoAmount = s.waiver.autoAmount !== false;
    s.waiver.autoRetainage = s.waiver.autoRetainage !== false;
    if (!WAIVER_DATA.states[s.waiver.state]) s.waiver.state = 'CA';
    if (WAIVER_DATA.types.indexOf(s.waiver.type) < 0) s.waiver.type = 'conditional-progress';
    s.app = 'PayAppOrbit';
    s.version = 1;
    return s;
  }

  function sampleState() {
    var s = blankState();
    var p = s.project;
    var t = todayISO();
    p.name = 'Maple Ridge Elementary — Electrical & Lighting';
    p.number = 'J-2417';
    p.siteAddress = '1200 School Street, Maple Ridge, OR 97035';
    p.ownerName = 'Maple Ridge School District';
    p.ownerAddress = '4100 Ridge Road, Maple Ridge, OR 97035';
    p.architectName = 'Harborline Architects';
    p.contractDate = '2026-07-15';
    p.contractSum = 480000;
    p.retWorkPct = 10;
    p.retStoredPct = 10;
    p.applicationNo = 1;
    p.appDate = t;
    p.periodFrom = monthStart(t);
    p.periodTo = monthEnd(t);
    p.prevEarned = 0;
    p.contractor = {
      name: 'Northline Electric, LLC',
      address: '88 Foundry Way, Suite 210, Portland, OR 97201',
      license: 'OR CCB #214587',
      contact: 'Dana Whitfield',
      phone: '(503) 555-0148',
      email: 'billing@northlineelectric.example'
    };
    s.lines = [
      newLine({ itemNo: '1', description: 'Mobilization & Temporary Power', scheduledValue: 28000, e: 28000, f: 0 }),
      newLine({ itemNo: '2', description: 'Switchgear & Distribution Equipment', scheduledValue: 96500, e: 0, f: 48000 }),
      newLine({ itemNo: '3', description: 'Branch Wiring & Devices', scheduledValue: 145000, e: 36250, f: 0 }),
      newLine({ itemNo: '4', description: 'Lighting Fixtures & Controls', scheduledValue: 88000, e: 12000, f: 8000 }),
      newLine({ itemNo: '5', description: 'Fire Alarm Systems (Electrical)', scheduledValue: 52500, e: 0, f: 0 }),
      newLine({ itemNo: '6', description: 'Low Voltage / Data Cabling', scheduledValue: 41000, e: 4500, f: 0 }),
      newLine({ itemNo: '7', description: 'Testing, Commissioning & Closeout', scheduledValue: 29000, e: 0, f: 0 })
    ];
    s.coLog = [
      { id: 'co1', number: 'CO-01', description: 'Additional lighting circuit in Gym', amount: 8400, date: '2026-10-12', status: 'approved' },
      { id: 'co2', number: 'CO-02', description: 'Value-engineering: switchgear substitution', amount: -3250, date: '2026-11-04', status: 'approved' },
      { id: 'co3', number: 'CO-03', description: 'Added exterior bollard lights', amount: 5200, date: '2026-12-10', status: 'pending' }
    ];
    syncCoLines(s);
    s.lines.forEach(function (l) {
      if (l.coId === 'co1') l.e = 2100;
      if (l.coId === 'co2') l.e = -3250;
    });
    return s;
  }

  /* Change orders → linked SOV lines (approved only) */
  function syncCoLines(state) {
    state.coLog.forEach(function (co) {
      var linked = null;
      for (var i = 0; i < state.lines.length; i++) { if (state.lines[i].coId === co.id) { linked = state.lines[i]; break; } }
      if (co.status === 'approved') {
        if (!linked) {
          state.lines.push(newLine({ itemNo: co.number, description: co.number + ' — ' + co.description, scheduledValue: co.amount, coId: co.id }));
        } else {
          linked.itemNo = co.number;
          linked.description = co.number + ' — ' + co.description;
          linked.scheduledValue = num(co.amount);
        }
      } else if (linked) {
        state.lines = state.lines.filter(function (l) { return l.coId !== co.id; });
      }
    });
    // drop linked lines whose CO no longer exists
    var coIds = {};
    state.coLog.forEach(function (co) { coIds[co.id] = true; });
    state.lines = state.lines.filter(function (l) { return !l.coId || coIds[l.coId]; });
  }

  /* ------------------------------------------------------------------ */
  /*  Calculations                                                       */
  /* ------------------------------------------------------------------ */
  function computeState(state) {
    var p = state.project;
    var workPct = num(p.retWorkPct);
    var storedPct = num(p.retStoredPct);
    var lines = state.lines.map(function (l) {
      var C = round2(num(l.scheduledValue));
      var D = round2(num(l.prevD));
      var E = round2(num(l.e));
      var F = round2(num(l.f));
      var G = round2(D + E + F);
      var retWork = round2((D + E) * workPct / 100);
      var retStored = round2(F * storedPct / 100);
      var ret = round2(retWork + retStored);
      var H = round2(C - G);
      var pct = C !== 0 ? G / C : 0;
      var isCo = !!l.coId;
      var bad, negative;
      if (isCo) {
        // change order lines: a negative scheduled value is a deduction and negative E bills the credit
        bad = (C > 0 && G > C + 0.009) || (C < 0 && G < C - 0.009);
        negative = C < 0 && G < C - 0.009;
      } else {
        bad = (C < 0) || (D < 0) || (E < 0) || (F < 0) || (G > C + 0.009);
        negative = C < 0 || D < 0 || E < 0 || F < 0;
      }
      return {
        id: l.id, itemNo: l.itemNo, description: l.description, coId: l.coId,
        C: C, D: D, E: E, F: F, G: G, H: H, pct: pct,
        retWork: retWork, retStored: retStored, ret: ret,
        over: bad, negative: negative
      };
    });
    function sum(key) { return round2(lines.reduce(function (a, l) { return a + (l[key] || 0); }, 0)); }
    var sumC = sum('C'), sumD = sum('D'), sumE = sum('E'), sumF = sum('F'), sumG = sum('G'), sumH = sum('H');
    var sumRet = sum('ret'), sumRetWork = sum('retWork'), sumRetStored = sum('retStored');

    var approvedCo = 0, pendingCo = 0, pendingCount = 0;
    state.coLog.forEach(function (co) {
      if (co.status === 'pending') { pendingCo = round2(pendingCo + num(co.amount)); pendingCount++; }
      else { approvedCo = round2(approvedCo + num(co.amount)); }
    });

    var L1 = round2(num(p.contractSum));
    var L2 = approvedCo;
    var L3 = round2(L1 + L2);
    var L4 = sumG;
    var L5a = sumRetWork;
    var L5b = sumRetStored;
    var L5 = round2(L5a + L5b);
    var L6 = round2(L4 - L5);
    var L7 = round2(num(p.prevEarned));
    var L8 = round2(L6 - L7);
    var L9 = round2(L3 - L6);
    var overallPct = sumC > 0 ? sumG / sumC : 0;
    var tieDiff = round2(sumC - L3);

    return {
      lines: lines, sumC: sumC, sumD: sumD, sumE: sumE, sumF: sumF, sumG: sumG, sumH: sumH,
      sumRet: sumRet, sumRetWork: sumRetWork, sumRetStored: sumRetStored,
      approvedCo: approvedCo, pendingCo: pendingCo, pendingCount: pendingCount,
      L1: L1, L2: L2, L3: L3, L4: L4, L5a: L5a, L5b: L5b, L5: L5, L6: L6, L7: L7, L8: L8, L9: L9,
      overallPct: overallPct, tieDiff: tieDiff, workPct: workPct, storedPct: storedPct
    };
  }

  function validateState(state, c) {
    var issues = [];
    var p = state.project;
    if (!state.lines.length) issues.push({ level: 'err', msg: 'Add at least one Schedule of Values line.' });
    if (Math.abs(c.tieDiff) > 0.009) {
      issues.push({ level: 'err', msg: 'Schedule of Values column C total (' + fmtMoney(c.sumC) + ') does not equal Contract Sum to Date, Line 3 (' + fmtMoney(c.L3) + '). Difference: ' + fmtMoney(c.tieDiff) + '.' });
    }
    c.lines.forEach(function (l) {
      var label = l.itemNo ? 'Item ' + l.itemNo : 'A line';
      if (l.over) {
        if (l.C >= 0) issues.push({ level: 'err', msg: label + ' is over-billed: total completed & stored ' + fmtMoney(l.G) + ' exceeds its scheduled value ' + fmtMoney(l.C) + '.' });
        else issues.push({ level: 'err', msg: label + ' over-credits a deduction line: total completed & stored ' + fmtMoney(l.G) + ' is below its scheduled value ' + fmtMoney(l.C) + '.' });
      }
      if (l.C < 0 && !l.coId) issues.push({ level: 'err', msg: label + ' has a negative scheduled value. Use a change order for deducts.' });
      if (l.negative && !l.coId) issues.push({ level: 'err', msg: label + ' has a negative value in column D, E or F.' });
    });
    var counts = {};
    state.lines.forEach(function (l) {
      var k = String(l.itemNo || '').trim().toUpperCase();
      if (k) counts[k] = (counts[k] || 0) + 1;
    });
    Object.keys(counts).forEach(function (k) {
      if (counts[k] > 1) issues.push({ level: 'warn', msg: 'Duplicate item number: ' + k + '.' });
    });
    if (!p.periodFrom || !p.periodTo) issues.push({ level: 'warn', msg: 'Enter the billing period (period from and period to).' });
    else if (parseISO(p.periodFrom) > parseISO(p.periodTo)) issues.push({ level: 'err', msg: 'Period from date is after period to date.' });
    if (!p.appDate) issues.push({ level: 'warn', msg: 'Enter the application date.' });
    if (!(num(p.applicationNo) >= 1)) issues.push({ level: 'err', msg: 'Application number must be 1 or more.' });
    if (c.L8 < -0.009) issues.push({ level: 'err', msg: 'Current payment due (Line 8) is negative (' + fmtMoney(c.L8) + '). Check previous certificates or over-billing.' });
    if (c.L7 > c.L6 + 0.009) issues.push({ level: 'err', msg: 'Previous certificates (Line 7) exceed total earned less retainage (Line 6).' });
    if (c.workPct < 0 || c.workPct > 100 || c.storedPct < 0 || c.storedPct > 100) issues.push({ level: 'err', msg: 'Retainage percentages must be between 0 and 100.' });
    if (c.pendingCount > 0) issues.push({ level: 'info', msg: c.pendingCount + ' pending change order(s) (' + fmtMoney(c.pendingCo) + ') are excluded from Line 2 until approved.' });
    if (c.overallPct > 1.0001) issues.push({ level: 'warn', msg: 'Overall percent complete exceeds 100%.' });
    if (!p.name && !p.ownerName) issues.push({ level: 'warn', msg: 'Add the project name and owner for the PDF.' });
    return issues;
  }

  /* ------------------------------------------------------------------ */
  /*  Waiver resolution                                                  */
  /* ------------------------------------------------------------------ */
  function effectiveWaiver(state, c) {
    var w = state.waiver, p = state.project;
    return {
      state: w.state, type: w.type,
      claimant: (p.contractor && p.contractor.name) || '',
      customer: w.customer || p.ownerName || '',
      owner: w.owner || p.ownerName || '',
      project: p.name || '',
      property: w.property || p.siteAddress || '',
      workDesc: w.workDesc || '',
      throughDate: w.throughDate || p.periodTo || '',
      signDate: w.signDate || p.appDate || todayISO(),
      amount: w.autoAmount ? c.L8 : num(w.amount),
      retainage: w.autoRetainage ? c.L5 : num(w.retainage),
      checkMaker: w.checkMaker || w.customer || p.ownerName || '',
      checkPayee: w.checkPayee || (p.contractor && p.contractor.name) || '',
      disputed: num(w.disputed), lender: w.lender || '', city: w.city || '', county: w.county || '',
      signerName: w.signerName || '', signerTitle: w.signerTitle || ''
    };
  }

  var DEFAULT_WAIVER_FIELDS = [
    { label: 'Claimant', value: '{{claimant}}' },
    { label: 'Customer', value: '{{customer}}' },
    { label: 'Owner', value: '{{owner}}' },
    { label: 'Property / job location', value: '{{property}}' },
    { label: 'Through date', value: '{{throughDate}}' },
    { label: 'Payment amount', value: '{{amount}}' }
  ];

  function waiverCtx(state, c) {
    var p = state.project;
    var w = effectiveWaiver(state, c);
    return {
      claimant: w.claimant, customer: w.customer, owner: w.owner, project: w.project, projectNo: p.number || '',
      property: w.property, workDesc: w.workDesc || 'construction work and materials',
      throughDate: fmtDateLong(w.throughDate), signDate: fmtDateLong(w.signDate),
      amount: fmtMoney(w.amount), retainage: fmtMoney(w.retainage), disputed: fmtMoney(w.disputed),
      checkMaker: w.checkMaker, checkPayee: w.checkPayee,
      city: w.city || '____________', county: w.county || '____________', lender: w.lender || '____________',
      signerName: w.signerName || '____________________________', signerTitle: w.signerTitle || '________________',
      contractorAddress: (p.contractor && p.contractor.address) || '____________________________',
      contractorPhone: (p.contractor && p.contractor.phone) || '________________',
      appNo: String(p.applicationNo || ''), projectNo: p.number || '—',
      line1: fmtMoney(c.L1), line2: fmtMoney(c.L2), line3: fmtMoney(c.L3), line4: fmtMoney(c.L4),
      line5: fmtMoney(c.L5), line6: fmtMoney(c.L6), line7: fmtMoney(c.L7), line8: fmtMoney(c.L8),
      pendingCo: fmtMoney(c.pendingCo)
    };
  }

  function resolveTemplate(str, ctx) {
    return String(str === null || str === undefined ? '' : str).replace(/\{\{(\w+)\}\}/g, function (m, k) {
      return (ctx[k] !== undefined && ctx[k] !== null && ctx[k] !== '') ? ctx[k] : m;
    });
  }

  function resolveWaiver(state, c) {
    var st = WAIVER_DATA.states[state.waiver.state] || WAIVER_DATA.states.CA;
    var form = st.forms[state.waiver.type] || st.forms['conditional-progress'];
    var ctx = waiverCtx(state, c);
    var rawFields = form.fields || DEFAULT_WAIVER_FIELDS;
    return {
      stateCode: state.waiver.state,
      stateMeta: st,
      form: form,
      title: resolveTemplate(form.title, ctx),
      notice: resolveTemplate(form.notice || '', ctx),
      cite: form.cite,
      url: form.url || '',
      statutory: !!form.statutory,
      notary: !!form.notary,
      fields: rawFields.map(function (f) { return { label: resolveTemplate(f.label, ctx), value: resolveTemplate(f.value, ctx) }; }),
      body: form.body.map(function (p) { return resolveTemplate(p, ctx); }),
      exceptionsTitle: form.exceptionsTitle || '',
      exceptions: (form.exceptions || []).map(function (e) { return resolveTemplate(e, ctx); }),
      signatureLabel: form.signatureLabel || "Claimant's Signature",
      note: form.note || '',
      ctx: ctx
    };
  }

  /* ------------------------------------------------------------------ */
  /*  DOM: summary, SOV list, CO list, history, preview                 */
  /* ------------------------------------------------------------------ */
  var S = null;
  var CURRENT = null;
  var MODE = 'pay';

  var INPUT_MAP = {
    projName: 'name', projNumber: 'number', siteAddress: 'siteAddress', ownerName: 'ownerName',
    ownerAddress: 'ownerAddress', architectName: 'architectName', contractDate: 'contractDate',
    appNo: 'applicationNo', appDate: 'appDate', periodFrom: 'periodFrom', periodTo: 'periodTo',
    contractSum: 'contractSum', prevEarned: 'prevEarned', retWorkPct: 'retWorkPct', retStoredPct: 'retStoredPct'
  };
  var NUMERIC_PROJECT = { contractSum: 1, prevEarned: 1, retWorkPct: 1, retStoredPct: 1, applicationNo: 1 };
  var CON_MAP = { conName: 'name', conAddress: 'address', conLicense: 'license', conContact: 'contact', conPhone: 'phone', conEmail: 'email' };
  var WAIVER_MAP = {
    wCustomer: 'customer', wOwner: 'owner', wProperty: 'property', wWorkDesc: 'workDesc',
    wThroughDate: 'throughDate', wSignDate: 'signDate', wAmount: 'amount', wRetainage: 'retainage',
    wCheckMaker: 'checkMaker', wCheckPayee: 'checkPayee', wDisputed: 'disputed', wLender: 'lender',
    wCity: 'city', wCounty: 'county', wSignerName: 'signerName', wSignerTitle: 'signerTitle'
  };

  function setTieBadge(c) {
    var el = $('tieBadge');
    if (!el) return;
    if (Math.abs(c.tieDiff) <= 0.009) {
      el.textContent = 'SOV ties to Line 3 — ' + fmtMoney(c.sumC);
      el.className = 'tie-badge ok';
    } else {
      el.textContent = 'SOV is ' + fmtMoney(c.tieDiff) + ' ' + (c.tieDiff > 0 ? 'over' : 'short of') + ' Line 3 (' + fmtMoney(c.L3) + ')';
      el.className = 'tie-badge bad';
    }
  }

  function renderSummary(c) {
    $('sum1').textContent = fmtMoney(c.L1);
    $('sum2').textContent = fmtMoney(c.L2);
    $('sum3').textContent = fmtMoney(c.L3);
    $('sum4').textContent = fmtMoney(c.L4);
    $('sum5a').textContent = fmtMoney(c.L5a);
    $('sum5b').textContent = fmtMoney(c.L5b);
    $('sum5').textContent = fmtMoney(c.L5);
    $('sum6').textContent = fmtMoney(c.L6);
    $('sum7').textContent = fmtMoney(c.L7);
    $('sum8').textContent = fmtMoney(c.L8);
    $('sum9').textContent = fmtMoney(c.L9);
    $('summaryTable').querySelector('tr[data-line="8"]').classList.toggle('negative', c.L8 < -0.009);
    $('summaryTable').querySelector('tr[data-line="2"]').classList.toggle('negative', c.L2 < -0.009);

    var issues = validateState(S, c);
    var errs = issues.filter(function (i) { return i.level === 'err'; });
    var warns = issues.filter(function (i) { return i.level === 'warn'; });
    var infos = issues.filter(function (i) { return i.level === 'info'; });
    var box = $('issueBox');
    if (!errs.length && !warns.length && !infos.length) {
      box.className = 'issue-box ok';
      box.innerHTML = '✓ Ready to send — the SOV ties to the contract sum and every line is within its scheduled value.';
    } else {
      box.className = 'issue-box';
      var title;
      if (errs.length) title = 'Not ready — ' + errs.length + ' error' + (errs.length > 1 ? 's' : '') + (warns.length ? ' · ' + warns.length + ' warning' + (warns.length > 1 ? 's' : '') : '');
      else if (warns.length) title = 'Ready — ' + warns.length + ' check' + (warns.length > 1 ? 's' : '') + ' to review';
      else title = 'Ready to send — ' + infos.length + ' note' + (infos.length > 1 ? 's' : '');
      var html = '<div class="issue-title">' + esc(title) + '</div><ul>';
      issues.forEach(function (i) { html += '<li class="' + i.level + '">' + esc(i.msg) + '</li>'; });
      html += '</ul>';
      box.innerHTML = html;
    }

    var rb = $('rolloverBtn');
    if (rb) rb.textContent = 'Create next application (#' + (Math.max(1, Math.floor(num(S.project.applicationNo) || 1)) + 1) + ')';
  }

  function renderSovList() {
    var host = $('sovList');
    var c = computeState(S);
    var byId = {};
    c.lines.forEach(function (l) { byId[l.id] = l; });
    host.innerHTML = S.lines.map(function (l) {
      var cl = byId[l.id] || { G: 0, H: 0, pct: 0, ret: 0 };
      var locked = !!l.coId;
      var dis = locked ? ' readonly' : '';
      return '<div class="sov-line' + ((cl.over || cl.negative) ? ' is-error' : '') + '" data-id="' + esc(l.id) + '">' +
        '<div class="sov-line-top">' +
          '<input type="text" data-f="itemNo" value="' + esc(l.itemNo) + '" aria-label="Item number" placeholder="No."' + dis + '>' +
          '<input type="text" data-f="description" value="' + esc(l.description) + '" aria-label="Description of work" placeholder="Description of work"' + dis + '>' +
          '<button type="button" class="item-remove" data-act="del" aria-label="Remove line">×</button>' +
        '</div>' +
        '<div class="sov-line-grid">' +
          '<label>C · Scheduled value<input type="number" step="0.01" inputmode="decimal" data-f="scheduledValue" value="' + num(l.scheduledValue) + '"' + dis + '></label>' +
          '<label>D · Previous (auto)<input type="number" data-f="prevD" value="' + num(l.prevD) + '" readonly tabindex="-1" aria-label="Work completed from previous application (read-only)"></label>' +
          '<label>E · Work this period<input type="number" step="0.01" inputmode="decimal" data-f="e" value="' + num(l.e) + '"></label>' +
          '<label>F · Materials stored<input type="number" step="0.01" inputmode="decimal" data-f="f" value="' + num(l.f) + '"></label>' +
        '</div>' +
        '<div class="sov-computed" data-comp>' +
          '<span>G total <b data-k="G">' + fmtMoney(cl.G) + '</b></span>' +
          '<span>% complete <b data-k="pct">' + fmtPct(cl.pct) + '</b></span>' +
          '<span>H balance <b data-k="H">' + fmtMoney(cl.H) + '</b></span>' +
          '<span>Retainage <b data-k="ret">' + fmtMoney(cl.ret) + '</b></span>' +
          (locked ? '<span class="co-tag">FROM CHANGE ORDER</span>' : '') +
        '</div>' +
      '</div>';
    }).join('');
    $('sovEmpty').hidden = S.lines.length > 0;
  }

  function updateSovComputed(c) {
    c.lines.forEach(function (l) {
      var el = document.querySelector('.sov-line[data-id="' + l.id + '"]');
      if (!el) return;
      el.classList.toggle('is-error', l.over || l.negative);
      var g = el.querySelector('[data-k="G"]'); if (g) g.textContent = fmtMoney(l.G);
      var p = el.querySelector('[data-k="pct"]'); if (p) p.textContent = fmtPct(l.pct);
      var h = el.querySelector('[data-k="H"]'); if (h) h.textContent = fmtMoney(l.H);
      var r = el.querySelector('[data-k="ret"]'); if (r) r.textContent = fmtMoney(l.ret);
    });
  }

  function renderCoList() {
    var host = $('coList');
    host.innerHTML = S.coLog.map(function (co) {
      return '<div class="co-line" data-id="' + esc(co.id) + '">' +
        '<div class="co-line-top">' +
          '<input type="text" data-f="number" value="' + esc(co.number) + '" aria-label="Change order number" placeholder="CO-01">' +
          '<input type="text" data-f="description" value="' + esc(co.description) + '" aria-label="Change order description" placeholder="Description">' +
          '<select data-f="status" aria-label="Change order status"><option value="approved"' + (co.status === 'approved' ? ' selected' : '') + '>Approved</option><option value="pending"' + (co.status === 'pending' ? ' selected' : '') + '>Pending</option></select>' +
          '<button type="button" class="item-remove" data-act="del-co" aria-label="Remove change order">×</button>' +
        '</div>' +
        '<div class="co-line-bottom">' +
          '<input type="date" data-f="date" value="' + esc(co.date) + '" aria-label="Change order date">' +
          '<input type="number" step="0.01" inputmode="decimal" data-f="amount" value="' + num(co.amount) + '" aria-label="Change order amount (negative for deductions)" placeholder="Amount">' +
        '</div>' +
      '</div>';
    }).join('');
    $('coEmpty').hidden = S.coLog.length > 0;
  }

  function renderHistory() {
    var host = $('historyList');
    var list = S.history.slice().reverse();
    host.innerHTML = list.map(function (h) {
      var snap = normalizeState({ project: h.project, lines: h.lines, coLog: h.coLog, waiver: h.waiver });
      var hc = computeState(snap);
      return '<div class="history-row" data-hid="' + esc(h.id) + '">' +
        '<span><b>Application #' + esc(h.applicationNo) + '</b> · ' + esc(fmtDateShort(h.periodFrom)) + ' – ' + esc(fmtDateShort(h.periodTo)) +
          ' · <span class="history-meta">Current due ' + fmtMoney(hc.L8) + ' · earned less retainage ' + fmtMoney(hc.L6) + '</span></span>' +
        '<span class="inline-actions">' +
          '<button type="button" class="btn-secondary btn-sm" data-act="hist-pdf">PDF</button>' +
          '<button type="button" class="btn-ghost btn-sm" data-act="hist-load">Load</button>' +
        '</span>' +
      '</div>';
    }).join('');
    $('historyEmpty').hidden = list.length > 0;
  }

  function setFormFromState() {
    Object.keys(INPUT_MAP).forEach(function (id) {
      var el = $(id);
      if (el) el.value = S.project[INPUT_MAP[id]] === null || S.project[INPUT_MAP[id]] === undefined ? '' : S.project[INPUT_MAP[id]];
    });
    Object.keys(CON_MAP).forEach(function (id) {
      var el = $(id);
      if (el) el.value = (S.project.contractor && S.project.contractor[CON_MAP[id]]) || '';
    });
    $('waiverState').value = S.waiver.state;
    $('waiverType').value = S.waiver.type;
    var c = computeState(S);
    var w = effectiveWaiver(S, c);
    $('wCustomer').value = w.customer;
    $('wOwner').value = w.owner;
    $('wProperty').value = w.property;
    $('wWorkDesc').value = w.workDesc;
    $('wThroughDate').value = w.throughDate;
    $('wSignDate').value = w.signDate;
    $('wAmount').value = Number(w.amount || 0).toFixed(2);
    $('wRetainage').value = Number(w.retainage || 0).toFixed(2);
    $('wCheckMaker').value = w.checkMaker;
    $('wCheckPayee').value = w.checkPayee;
    $('wDisputed').value = S.waiver.disputed;
    $('wLender').value = S.waiver.lender;
    $('wCity').value = S.waiver.city;
    $('wCounty').value = S.waiver.county;
    $('wSignerName').value = S.waiver.signerName;
    $('wSignerTitle').value = S.waiver.signerTitle;
  }

  function resetWaiverFromProject() {
    var w = S.waiver, p = S.project;
    var c = computeState(S);
    w.customer = p.ownerName || '';
    w.owner = p.ownerName || '';
    w.property = p.siteAddress || '';
    w.throughDate = p.periodTo || '';
    w.signDate = p.appDate || todayISO();
    w.checkMaker = p.ownerName || '';
    w.checkPayee = (p.contractor && p.contractor.name) || '';
    w.autoAmount = true;
    w.autoRetainage = true;
    w.amount = c.L8;
    w.retainage = c.L5;
  }

  /* ------------------------------------------------------------------ */
  /*  Preview (HTML)                                                     */
  /* ------------------------------------------------------------------ */
  function payPreviewHtml(c) {
    var p = S.project, con = p.contractor || {};
    function lines(v) { return nl2br(v || '—'); }
    var metaRows = [
      ['Application No.', String(p.applicationNo || 1)],
      ['Application date', fmtDateShort(p.appDate)],
      ['Period from', fmtDateShort(p.periodFrom)],
      ['Period to', fmtDateShort(p.periodTo)],
      ['Contract date', p.contractDate ? fmtDateShort(p.contractDate) : '—']
    ].map(function (r) { return '<div class="pa-metarow"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>'; }).join('');

    var sumRows = [
      ['1', 'Original contract sum', c.L1, ''],
      ['2', 'Net change by change orders', c.L2, ''],
      ['3', 'Contract sum to date (1 ± 2)', c.L3, ''],
      ['4', 'Total completed and stored to date', c.L4, ''],
      ['5a', 'Retainage — completed work (' + fmtPct(c.workPct / 100) + ')', c.L5a, 'sub'],
      ['5b', 'Retainage — stored materials (' + fmtPct(c.storedPct / 100) + ')', c.L5b, 'sub'],
      ['5', 'Total retainage (5a + 5b)', c.L5, ''],
      ['6', 'Total earned less retainage (4 - 5)', c.L6, ''],
      ['7', 'Less previous certificates for payment', c.L7, ''],
      ['8', 'CURRENT PAYMENT DUE (6 - 7)', c.L8, 'major'],
      ['9', 'Balance to finish, including retainage (3 - 6)', c.L9, '']
    ].map(function (r) {
      return '<tr class="' + (r[3] === 'sub' ? 'sub' : r[3] === 'major' ? 'major' : '') + '"><td>' + esc(r[0]) + '. ' + esc(r[1]) + '</td><td class="num">' + esc(fmtMoney(r[2])) + '</td></tr>';
    }).join('');

    var coHtml = '';
    if (S.coLog.length) {
      var coRows = S.coLog.map(function (co) {
        return '<tr><td>' + esc(co.number) + '</td><td>' + esc(co.description) + '</td><td>' + esc(fmtDateShort(co.date)) + '</td><td>' + esc(co.status === 'pending' ? 'Pending' : 'Approved') + '</td><td class="num">' + esc(fmtMoney(co.amount)) + '</td></tr>';
      }).join('');
      coHtml = '<table class="pa-table"><colgroup><col style="width:12%"><col style="width:44%"><col style="width:15%"><col style="width:13%"><col style="width:16%"></colgroup>' +
        '<thead><tr><th>Change order</th><th>Description</th><th>Date</th><th>Status</th><th class="num">Amount</th></tr></thead>' +
        '<tbody>' + coRows +
        '<tr class="total"><td colspan="4">Net change by approved change orders (Line 2)</td><td class="num">' + esc(fmtMoney(c.L2)) + '</td></tr>' +
        (c.pendingCount ? '<tr class="sub"><td colspan="4">Pending (excluded): ' + c.pendingCount + ' order(s)</td><td class="num">' + esc(fmtMoney(c.pendingCo)) + '</td></tr>' : '') +
        '</tbody></table>';
    }

    var page1 = '<div class="paper">' +
      '<div class="paper-accent"></div>' +
      '<div class="pa-top">' +
        '<div>' +
          '<div class="pa-bizname">' + esc(con.name || 'Contractor') + '</div>' +
          '<div class="pa-bizline">' + lines(con.address) + '</div>' +
          '<div class="pa-bizline">' + esc([con.license, con.phone, con.email].filter(Boolean).join(' · ')) + '</div>' +
        '</div>' +
        '<div class="pa-doctitle">' +
          '<div class="kicker">G702 / G703-style</div>' +
          '<h3>Application for Payment</h3>' +
          '<div class="sub">Application No. ' + esc(p.applicationNo || 1) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="pa-projgrid">' +
        '<div>' +
          '<div class="pa-lab">Project</div><div class="pa-val">' + esc(p.name || '—') + (p.number ? ' (No. ' + esc(p.number) + ')' : '') + '</div>' +
          '<div class="pa-lab" style="margin-top:6px;">Project address / job location</div><div class="pa-val">' + lines(p.siteAddress) + '</div>' +
          '<div class="pa-lab" style="margin-top:6px;">Owner</div><div class="pa-val">' + lines(p.ownerName || '—') + (p.ownerAddress ? '<br>' + lines(p.ownerAddress) : '') + '</div>' +
          '<div class="pa-lab" style="margin-top:6px;">Architect</div><div class="pa-val">' + lines(p.architectName) + '</div>' +
        '</div>' +
        '<div>' + metaRows +
          '<div class="pa-metarow"><span>Contract sum (Line 1)</span><span>' + esc(fmtMoney(c.L1)) + '</span></div>' +
          '<div class="pa-metarow"><span>Retainage</span><span>' + esc(fmtPct(c.workPct / 100)) + ' work / ' + esc(fmtPct(c.storedPct / 100)) + ' stored</span></div>' +
        '</div>' +
      '</div>' +
      '<table class="pa-table">' +
        '<colgroup><col style="width:76%"><col style="width:24%"></colgroup>' +
        '<thead><tr><th>Application for payment — summary</th><th class="num">Amount (USD)</th></tr></thead>' +
        '<tbody>' + sumRows + '</tbody>' +
      '</table>' +
      coHtml +
      '<div class="pa-cert">The undersigned Contractor certifies that to the best of the Contractor\'s knowledge, information and belief the Work covered by this Application for Payment has been completed in accordance with the Contract Documents, that all amounts have been paid by the Contractor for Work for which previous Certificates for Payment were issued and payments received from the Owner, and that current payment shown herein is now due.</div>' +
      '<div class="pa-sign-grid">' +
        '<div class="pa-signbox"><b>Contractor</b>' + esc(con.name || '—') + '<br>By (signature): ______________________<br>Title: ____________________ &nbsp; Date: __________</div>' +
        '<div class="pa-signbox"><b>Received by Owner / Architect</b>By (signature): ______________________<br>Title: ____________________ &nbsp; Date: __________</div>' +
      '</div>' +
      '<div class="pa-footer">G702/G703-style form — not an official AIA document; not affiliated with or endorsed by The American Institute of Architects. Provided for convenience only; not legal advice.</div>' +
    '</div>';

    var rows = c.lines.map(function (l) {
      return '<tr' + (l.over || l.negative ? ' style="background:#fef2f2;"' : '') + '>' +
        '<td>' + esc(l.itemNo) + '</td>' +
        '<td class="desc">' + esc(l.description) + '</td>' +
        '<td class="num">' + esc(fmtMoney(l.C)) + '</td>' +
        '<td class="num">' + esc(fmtMoney(l.D)) + '</td>' +
        '<td class="num">' + esc(fmtMoney(l.E)) + '</td>' +
        '<td class="num">' + esc(fmtMoney(l.F)) + '</td>' +
        '<td class="num">' + esc(fmtMoney(l.G)) + '</td>' +
        '<td class="num">' + esc(fmtPct(l.pct)) + '</td>' +
        '<td class="num">' + esc(fmtMoney(l.H)) + '</td>' +
        '<td class="num">' + esc(fmtMoney(l.ret)) + '</td>' +
      '</tr>';
    }).join('');
    if (!rows) rows = '<tr><td colspan="10">No Schedule of Values lines.</td></tr>';

    var page2 = '<div class="paper">' +
      '<div class="pa-top">' +
        '<div><div class="pa-doctitle" style="text-align:left;"><div class="kicker">G703-style continuation sheet</div><h3>Continuation Sheet</h3></div></div>' +
        '<div class="pa-doctitle"><div class="sub">Application No. ' + esc(p.applicationNo || 1) + '<br>Period ' + esc(fmtDateShort(p.periodFrom)) + ' – ' + esc(fmtDateShort(p.periodTo)) + '</div></div>' +
      '</div>' +
      '<div class="pa-val" style="margin-top:4px;color:#64748b;">' + esc(p.name || 'Project') + (p.number ? ' (No. ' + esc(p.number) + ')' : '') + ' · Owner: ' + esc(p.ownerName || '—') + '</div>' +
      '<table class="pa-table pa-cols">' +
        '<colgroup><col style="width:3.9%"><col style="width:22.1%"><col style="width:10.2%"><col style="width:10.9%"><col style="width:10.2%"><col style="width:10.2%"><col style="width:10.9%"><col style="width:4.9%"><col style="width:8.5%"><col style="width:8.2%"></colgroup>' +
        '<thead><tr>' +
          '<th>A</th><th>B · Description of work</th><th class="num">C · Scheduled value</th><th class="num">D · Previous</th><th class="num">E · This period</th><th class="num">F · Stored</th><th class="num">G · Total to date</th><th class="num">%</th><th class="num">H · Balance</th><th class="num">I · Retainage</th>' +
        '</tr></thead>' +
        '<tbody>' + rows +
          '<tr class="grand"><td></td><td>GRAND TOTAL</td><td class="num">' + esc(fmtMoney(c.sumC)) + '</td><td class="num">' + esc(fmtMoney(c.sumD)) + '</td><td class="num">' + esc(fmtMoney(c.sumE)) + '</td><td class="num">' + esc(fmtMoney(c.sumF)) + '</td><td class="num">' + esc(fmtMoney(c.sumG)) + '</td><td class="num">' + esc(fmtPct(c.overallPct)) + '</td><td class="num">' + esc(fmtMoney(c.sumH)) + '</td><td class="num">' + esc(fmtMoney(c.sumRet)) + '</td></tr>' +
        '</tbody>' +
      '</table>' +
      '<div class="pa-footer">Column C grand total ' + (Math.abs(c.tieDiff) <= 0.009 ? 'ties to Application Line 3, Contract Sum to Date (' + esc(fmtMoney(c.L3)) + ')' : 'does NOT tie to Application Line 3 (' + esc(fmtMoney(c.L3)) + '); difference ' + esc(fmtMoney(c.tieDiff))) + '. G = D + E + F · % = G ÷ C · H = C - G · I = retainage on completed work and stored materials.</div>' +
    '</div>';

    return page1 + page2;
  }

  function renderWaiverPreview(c) {
    var r = resolveWaiver(S, c);
    var ctx = r.ctx;
    var fieldsHtml = r.fields.map(function (f) {
      return '<div class="wd-field"><span>' + esc(f.label) + ':</span><span>' + esc(f.value) + '</span></div>';
    }).join('');
    var bodyHtml = r.body.map(function (p) { return '<div class="wd-p">' + esc(p) + '</div>'; }).join('');
    var excHtml = '';
    if (r.exceptions.length) {
      excHtml = '<div class="wd-h">' + esc(r.exceptionsTitle || 'Exceptions') + '</div><ul class="wd-list">' +
        r.exceptions.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>';
    }
    var notaryHtml = '';
    if (r.notary) {
      var oathLine = r.stateCode === 'MS'
        ? 'SWORN TO AND SUBSCRIBED BEFORE ME, this the ____ day of ____________, 20___.'
        : 'This instrument was acknowledged before me on this ____ day of ______________, 20___, by ' + (esc(ctx.signerName) || '______________________________') + ' (' + (esc(ctx.signerTitle) || 'title') + ') as lien claimant.';
      notaryHtml = '<div class="wd-notary">State of ________ )<br>County of ' + (esc(ctx.county) || '________') + ' ) ss.<br><br>' + oathLine + '<br><br>' +
        '____________________________________ &nbsp; Notary Public / Notarial officer &nbsp;&nbsp; My commission expires: ____________</div>';
    }
    var signIso = effectiveWaiver(S, c).signDate;
    var html = '<div class="paper waiver-doc">' +
      '<div class="paper-accent"></div>' +
      '<div class="wd-title">' + esc(r.title) + '</div>' +
      '<div class="wd-cite">' + esc(r.cite) + (r.statutory ? ' · Statutory form' : ' · Standard form (non-statutory)') + (r.notary ? ' · Notarization required' : '') + '</div>' +
      (r.notice ? '<div class="wd-notice">' + esc(r.notice) + '</div>' : '') +
      '<div class="wd-fields">' + fieldsHtml + '</div>' +
      bodyHtml + excHtml +
      '<div class="wd-sig">' +
        '<div><div class="wd-sigline"></div>' + esc(r.signatureLabel) + '<br>' + (esc(ctx.signerName) || 'Printed name: ________________') + '</div>' +
        '<div><div class="wd-sigline"></div>Title: ' + (esc(ctx.signerTitle) || '________________') + '<br>Company: ' + esc(ctx.claimant || '________________') + '</div>' +
        '<div><div class="wd-sigline"></div>Date: ' + esc(fmtDateLong(signIso)) + '</div>' +
      '</div>' +
      notaryHtml +
      (r.note ? '<div class="wd-note">' + esc(r.note) + '</div>' : '') +
      '<div class="wd-disclaimer">' + esc(WAIVER_DATA.disclaimer) + ' Citation checked ' + esc(WAIVER_DATA.verified) + '.</div>' +
    '</div>';
    $('waiverPreview').innerHTML = html;
  }

  function renderPreview(c) {
    if (MODE === 'pay') {
      $('docPreview').innerHTML = payPreviewHtml(c);
      $('docPreview').hidden = false;
      $('waiverPreview').hidden = true;
    } else {
      $('waiverPreview').hidden = false;
      $('docPreview').hidden = true;
      renderWaiverPreview(c);
    }
  }

  function renderWaiverInfo() {
    var st = WAIVER_DATA.states[S.waiver.state] || WAIVER_DATA.states.CA;
    var form = st.forms[S.waiver.type];
    var el = $('waiverInfo');
    var html = '<div class="issue-title">' + esc(form.title) + '</div>' +
      '<div>' + (form.statutory ? 'Statutory form' : 'Standard form (non-statutory)') + ' · ' + esc(form.cite) +
      (form.notary ? ' · Notarization required' : '') + '</div>' +
      '<div class="small" style="margin-top:4px;">' + esc(st.note) + '</div>';
    if (form.note) html += '<div class="small" style="margin-top:4px;">' + esc(form.note) + '</div>';
    el.innerHTML = html;
  }

  /* ------------------------------------------------------------------ */
  /*  Refresh + persistence                                              */
  /* ------------------------------------------------------------------ */
  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ app: 'PayAppOrbit', version: 1, savedAt: new Date().toISOString(), state: S }));
    } catch (e) { /* private mode / quota */ }
  }

  function refresh() {
    var c = computeState(S);
    CURRENT = c;
    if (S.waiver.autoAmount) S.waiver.amount = c.L8;
    if (S.waiver.autoRetainage) S.waiver.retainage = c.L5;
    if (document.activeElement !== $('wAmount') && S.waiver.autoAmount) $('wAmount').value = c.L8.toFixed(2);
    if (document.activeElement !== $('wRetainage') && S.waiver.autoRetainage) $('wRetainage').value = c.L5.toFixed(2);
    setTieBadge(c);
    renderSummary(c);
    updateSovComputed(c);
    renderPreview(c);
    saveLocal();
    window.__payapporbitCurrent = c;
  }

  function fullRender() {
    CURRENT = computeState(S);
    setFormFromState();
    renderSovList();
    renderCoList();
    renderHistory();
    renderWaiverInfo();
    refresh();
  }

  var toastTimer = null;
  function toast(msg, isError) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isError ? ' error' : '');
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3400);
  }

  /* ------------------------------------------------------------------ */
  /*  PDF helpers                                                        */
  /* ------------------------------------------------------------------ */
  var PAGE_W = 612, PAGE_H = 792;
  var HANGUL_RE = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/;
  var KANA_RE = /[\u3040-\u30FF\u31F0-\u31FF]/;
  var CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF]/;
  var CP1252_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';

  function isWinAnsiSafe(text) {
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var c = ch.charCodeAt(0);
      if (c === 10 || c === 13) continue;
      if (c >= 0x20 && c <= 0x7E) continue;
      if (c >= 0xA0 && c <= 0xFF) continue;
      if (CP1252_EXTRA.indexOf(ch) >= 0) continue;
      return false;
    }
    return true;
  }

  var fontBytesCache = {};
  function fetchFontBytes(key) {
    if (fontBytesCache[key]) return Promise.resolve(fontBytesCache[key]);
    var url = key === 'nanum' ? 'assets/vendor/fonts/NanumGothic-Regular.ttf' : 'assets/vendor/fonts/MPLUS1p-Regular.ttf';
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error('font fetch failed: ' + res.status);
      return res.arrayBuffer();
    }).then(function (buf) {
      fontBytesCache[key] = new Uint8Array(buf);
      return fontBytesCache[key];
    });
  }

  function pickFontKey(text) {
    if (HANGUL_RE.test(text)) return 'nanum';
    if (KANA_RE.test(text) || CJK_RE.test(text)) return 'mplus';
    if (!isWinAnsiSafe(text)) return 'mplus';
    return 'helvetica';
  }

  async function pickFonts(pdfDoc, text) {
    var key = pickFontKey(text);
    if (key === 'helvetica') {
      return {
        font: await pdfDoc.embedFont(StandardFonts.Helvetica),
        bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
        cjk: false
      };
    }
    var bytes = await fetchFontBytes(key);
    var f = await pdfDoc.embedFont(bytes, { subset: false });
    return { font: f, bold: f, cjk: true };
  }

  function tw(f, str, size) { return f.widthOfTextAtSize(String(str), size); }

  function wrapText(f, text, size, maxWidth) {
    var out = [];
    var paras = String(text === null || text === undefined ? '' : text).split(/\r?\n/);
    paras.forEach(function (para) {
      if (para === '') { out.push(''); return; }
      var words = para.split(' ');
      var line = '';
      words.forEach(function (word) {
        var test = line ? line + ' ' + word : word;
        if (tw(f, test, size) <= maxWidth) { line = test; return; }
        if (line) { out.push(line); line = ''; }
        while (word && tw(f, word, size) > maxWidth) {
          var cut = 1;
          while (cut < word.length && tw(f, word.slice(0, cut + 1), size) <= maxWidth) cut++;
          out.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        line = word;
      });
      if (line) out.push(line);
    });
    return out;
  }

  function drawText(page, str, x, y, o) {
    if (str === null || str === undefined || str === '') return;
    page.drawText(String(str), { x: x, y: y, size: o.size, font: o.font, color: o.color });
  }
  function drawRight(page, str, rightX, y, o) {
    if (str === null || str === undefined || str === '') return;
    var s = String(str);
    var w = tw(o.font, s, o.size);
    page.drawText(s, { x: rightX - w, y: y, size: o.size, font: o.font, color: o.color });
  }
  function drawCenter(page, str, cx, y, o) {
    if (str === null || str === undefined || str === '') return;
    var s = String(str);
    var w = tw(o.font, s, o.size);
    page.drawText(s, { x: cx - w / 2, y: y, size: o.size, font: o.font, color: o.color });
  }

  function collectPayText(state, c) {
    var p = state.project, con = p.contractor || {};
    var parts = [p.name, p.number, p.siteAddress, p.ownerName, p.ownerAddress, p.architectName,
      con.name, con.address, con.license, con.contact, con.phone, con.email,
      p.contractDate, fmtDateShort(p.appDate), fmtDateLong(p.appDate), fmtDateShort(p.periodFrom), fmtDateShort(p.periodTo)];
    state.lines.forEach(function (l) { parts.push(l.itemNo, l.description); });
    state.coLog.forEach(function (co) { parts.push(co.number, co.description, co.date); });
    [c.L1, c.L2, c.L3, c.L4, c.L5a, c.L5b, c.L5, c.L6, c.L7, c.L8, c.L9, c.sumC, c.sumD, c.sumE, c.sumF, c.sumG, c.sumH, c.sumRet, c.approvedCo, c.pendingCo].forEach(function (v) { parts.push(fmtMoney(v)); });
    parts.push(fmtPct(c.overallPct));
    return parts.filter(Boolean).join('\n');
  }

  function footerPages(pdfDoc, fonts, note) {
    var pages = pdfDoc.getPages();
    var total = pages.length;
    var gray = rgb(0.58, 0.64, 0.72);
    pages.forEach(function (pg, i) {
      drawCenter(pg, note, PAGE_W / 2, 20, { size: 6.2, font: fonts.font, color: gray });
      drawRight(pg, 'Page ' + (i + 1) + ' of ' + total, PAGE_W - 28, 20, { size: 6.2, font: fonts.font, color: gray });
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Pay application PDF (Letter, G702/G703-style)                      */
  /* ------------------------------------------------------------------ */
  async function buildPayAppPdf(state, c) {
    var pdfDoc = await PDFDocument.create();
    pdfDoc.registerFontkit(fontkit);
    var fonts = await pickFonts(pdfDoc, collectPayText(state, c));
    var font = fonts.font, bold = fonts.bold;
    var BLUE = rgb(0.114, 0.306, 0.847);
    var INK = rgb(0.06, 0.09, 0.16);
    var SLATE = rgb(0.39, 0.455, 0.545);
    var LIGHT = rgb(0.886, 0.91, 0.941);
    var WHITE = rgb(1, 1, 1);
    var p = state.project, con = p.contractor || {};
    var x0 = 42, rightX = PAGE_W - 42, W = rightX - x0;
    var logoUrl = activeLogo();
    var logoImg = logoUrl ? await embedLogoImage(pdfDoc, logoUrl) : null;

    var ctx = { page: null, y: 0 };
    function newFlowPage(title) {
      var pg = pdfDoc.addPage([PAGE_W, PAGE_H]);
      ctx.page = pg;
      ctx.y = PAGE_H - 44;
      pg.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: BLUE });
      if (title) {
        drawText(pg, 'APPLICATION FOR PAYMENT — Continued', x0, PAGE_H - 34, { size: 7.6, font: bold, color: SLATE });
        drawRight(pg, 'Application No. ' + (p.applicationNo || 1), rightX, PAGE_H - 34, { size: 7.6, font: bold, color: SLATE });
        pg.drawLine({ start: { x: x0, y: PAGE_H - 40 }, end: { x: rightX, y: PAGE_H - 40 }, thickness: 0.5, color: LIGHT });
        ctx.y = PAGE_H - 52;
      }
      return pg;
    }
    function ensure(h) {
      if (!ctx.page || ctx.y - h < 46) newFlowPage(true);
    }

    /* ---------- page 1: summary ---------- */
    var page = newFlowPage(false);
    var hy = PAGE_H - 40;
    var logoH = 0;
    if (logoImg) {
      var lsc = Math.min(120 / (logoImg.width || 200), 30 / (logoImg.height || 60));
      var liw = (logoImg.width || 200) * lsc, lih = (logoImg.height || 60) * lsc;
      page.drawImage(logoImg, { x: x0, y: hy + 2 - lih, width: liw, height: lih });
      logoH = lih + 6;
    }
    // left header
    drawText(page, con.name || 'Contractor', x0, hy - 8 - logoH, { size: 13, font: bold, color: INK });
    var ly = hy - 20 - logoH;
    var leftLines = [con.address, [con.license, con.phone, con.email].filter(Boolean).join(' · ')].filter(Boolean);
    leftLines.forEach(function (ln) {
      wrapText(font, ln, 8, 270).forEach(function (l) {
        drawText(page, l, x0, ly, { size: 8, font: font, color: SLATE });
        ly -= 9.5;
      });
    });
    // right header
    drawRight(page, 'G702 / G703-STYLE', rightX, hy - 8, { size: 7.5, font: bold, color: SLATE });
    drawRight(page, 'APPLICATION FOR PAYMENT', rightX, hy - 25, { size: 18, font: bold, color: BLUE });
    drawRight(page, 'Application No. ' + (p.applicationNo || 1), rightX, hy - 38, { size: 9, font: bold, color: INK });
    drawRight(page, 'Not an official AIA form', rightX, hy - 49, { size: 6.8, font: font, color: SLATE });

    ctx.y = Math.min(ly, hy - 56) - 6;
    page.drawLine({ start: { x: x0, y: ctx.y }, end: { x: rightX, y: ctx.y }, thickness: 0.7, color: LIGHT });
    ctx.y -= 12;

    // project info grid
    var colR = 344, colRW = rightX - colR;
    var py = ctx.y;
    function field(label, value) {
      drawText(page, String(label).toUpperCase(), x0, py, { size: 6.8, font: bold, color: SLATE });
      py -= 9.5;
      var lines = wrapText(font, value || '—', 8.6, colR - x0 - 18).slice(0, 4);
      lines.forEach(function (ln) { drawText(page, ln, x0, py, { size: 8.6, font: font, color: INK }); py -= 10; });
      py -= 5;
    }
    field('Project', (p.name || '—') + (p.number ? '  (No. ' + p.number + ')' : ''));
    field('Project address / job location', p.siteAddress);
    field('Owner', (p.ownerName || '—') + (p.ownerAddress ? '\n' + p.ownerAddress : ''));
    field('Architect', p.architectName);

    var ry = ctx.y;
    var metaRows = [
      ['Application date', fmtDateShort(p.appDate)],
      ['Period from', fmtDateShort(p.periodFrom)],
      ['Period to', fmtDateShort(p.periodTo)],
      ['Contract date', p.contractDate ? fmtDateShort(p.contractDate) : '—'],
      ['Retainage', fmtPct(c.workPct / 100) + ' work / ' + fmtPct(c.storedPct / 100) + ' stored']
    ];
    metaRows.forEach(function (r) {
      drawText(page, r[0], colR, ry, { size: 7.4, font: font, color: SLATE });
      drawRight(page, r[1], rightX, ry, { size: 8, font: bold, color: INK });
      page.drawLine({ start: { x: colR, y: ry - 3.5 }, end: { x: rightX, y: ry - 3.5 }, thickness: 0.4, color: LIGHT });
      ry -= 13;
    });
    ctx.y = Math.min(py, ry) - 4;

    /* summary lines */
    ensure(190);
    page.drawRectangle({ x: x0, y: ctx.y - 14, width: W, height: 14, color: BLUE });
    drawText(page, 'APPLICATION FOR PAYMENT — SUMMARY', x0 + 5, ctx.y - 10.2, { size: 7.6, font: bold, color: WHITE });
    drawRight(page, 'AMOUNT (USD)', rightX - 5, ctx.y - 10.2, { size: 7.6, font: bold, color: WHITE });
    ctx.y -= 14;

    var sumRows = [
      ['1', 'Original contract sum', c.L1, 'n'],
      ['2', 'Net change by change orders', c.L2, 'n'],
      ['3', 'Contract sum to date (1 ± 2)', c.L3, 'n'],
      ['4', 'Total completed and stored to date', c.L4, 'n'],
      ['5a', 'Retainage: ' + fmtPct(c.workPct / 100) + ' of completed work', c.L5a, 'sub'],
      ['5b', 'Retainage: ' + fmtPct(c.storedPct / 100) + ' of stored material', c.L5b, 'sub'],
      ['5', 'Total retainage (5a + 5b)', c.L5, 'n'],
      ['6', 'Total earned less retainage (4 - 5)', c.L6, 'n'],
      ['7', 'Less previous certificates for payment', c.L7, 'n'],
      ['8', 'CURRENT PAYMENT DUE (6 - 7)', c.L8, 'major'],
      ['9', 'Balance to finish, including retainage (3 - 6)', c.L9, 'n']
    ];
    sumRows.forEach(function (r) {
      var isMajor = r[3] === 'major';
      var isSub = r[3] === 'sub';
      var rh = isMajor ? 17 : 13.5;
      ensure(rh + 4);
      if (isMajor) {
        ctx.page.drawRectangle({ x: x0, y: ctx.y - rh, width: W, height: rh, color: BLUE });
        drawText(ctx.page, r[0] + '.  ' + r[1], x0 + 5, ctx.y - 11.5, { size: 8.6, font: bold, color: WHITE });
        drawRight(ctx.page, fmtMoney(r[2]), rightX - 5, ctx.y - 11.5, { size: 9, font: bold, color: WHITE });
      } else {
        drawText(ctx.page, r[0] + '.  ' + r[1], x0 + (isSub ? 14 : 5), ctx.y - 9.6, { size: isSub ? 7.6 : 8.4, font: isSub ? font : bold, color: isSub ? SLATE : INK });
        drawRight(ctx.page, fmtMoney(r[2]), rightX - 5, ctx.y - 9.6, { size: isSub ? 7.6 : 8.4, font: isSub ? font : bold, color: isSub ? SLATE : INK });
        ctx.page.drawLine({ start: { x: x0, y: ctx.y - rh }, end: { x: rightX, y: ctx.y - rh }, thickness: 0.4, color: LIGHT });
      }
      ctx.y -= rh;
    });
    ctx.y -= 8;

    /* change order summary */
    if (state.coLog.length) {
      ensure(44);
      drawText(page = ctx.page, 'CHANGE ORDER SUMMARY', x0, ctx.y - 8, { size: 8.6, font: bold, color: BLUE });
      ctx.y -= 16;
      // header
      ctx.page.drawRectangle({ x: x0, y: ctx.y - 12, width: W, height: 12, color: rgb(0.93, 0.945, 0.97) });
      drawText(ctx.page, 'NO.', x0 + 4, ctx.y - 8.8, { size: 6.6, font: bold, color: SLATE });
      drawText(ctx.page, 'DESCRIPTION', x0 + 56, ctx.y - 8.8, { size: 6.6, font: bold, color: SLATE });
      drawText(ctx.page, 'DATE', x0 + 320, ctx.y - 8.8, { size: 6.6, font: bold, color: SLATE });
      drawText(ctx.page, 'STATUS', x0 + 390, ctx.y - 8.8, { size: 6.6, font: bold, color: SLATE });
      drawRight(ctx.page, 'AMOUNT', rightX - 4, ctx.y - 8.8, { size: 6.6, font: bold, color: SLATE });
      ctx.y -= 12;
      state.coLog.forEach(function (co) {
        var dl = wrapText(font, co.description || '', 7.4, 256);
        var rh = Math.max(12, dl.length * 8.6 + 3);
        ensure(rh + 4);
        drawText(ctx.page, co.number || '', x0 + 4, ctx.y - 9.4, { size: 7.4, font: bold, color: INK });
        dl.forEach(function (ln, i) { drawText(ctx.page, ln, x0 + 56, ctx.y - 9.4 - i * 8.6, { size: 7.4, font: font, color: INK }); });
        drawText(ctx.page, fmtDateShort(co.date), x0 + 320, ctx.y - 9.4, { size: 7.4, font: font, color: INK });
        drawText(ctx.page, co.status === 'pending' ? 'Pending' : 'Approved', x0 + 390, ctx.y - 9.4, { size: 7.4, font: font, color: co.status === 'pending' ? SLATE : INK });
        drawRight(ctx.page, fmtMoney(co.amount), rightX - 4, ctx.y - 9.4, { size: 7.4, font: bold, color: INK });
        ctx.page.drawLine({ start: { x: x0, y: ctx.y - rh }, end: { x: rightX, y: ctx.y - rh }, thickness: 0.4, color: LIGHT });
        ctx.y -= rh;
      });
      // totals
      ensure(26);
      drawText(ctx.page, 'Net change by approved change orders (Line 2)', x0 + 56, ctx.y - 9.4, { size: 7.8, font: bold, color: INK });
      drawRight(ctx.page, fmtMoney(c.L2), rightX - 4, ctx.y - 9.4, { size: 7.8, font: bold, color: INK });
      ctx.y -= 12;
      if (c.pendingCount) {
        drawText(ctx.page, 'Pending change orders — excluded until approved', x0 + 56, ctx.y - 9.4, { size: 7.4, font: font, color: SLATE });
        drawRight(ctx.page, fmtMoney(c.pendingCo), rightX - 4, ctx.y - 9.4, { size: 7.4, font: font, color: SLATE });
        ctx.y -= 12;
      }
      ctx.y -= 6;
    }

    /* certification and signatures */
    ensure(96);
    var cert = 'The undersigned Contractor certifies that to the best of the Contractor\'s knowledge, information and belief the Work covered by this Application for Payment has been completed in accordance with the Contract Documents, that all amounts have been paid by the Contractor for Work for which previous Certificates for Payment were issued and payments received from the Owner, and that current payment shown herein is now due.';
    wrapText(font, cert, 7.6, W).forEach(function (ln) {
      ensure(12);
      drawText(ctx.page, ln, x0, ctx.y - 8, { size: 7.6, font: font, color: rgb(0.2, 0.26, 0.36) });
      ctx.y -= 9.4;
    });
    ctx.y -= 12;
    ensure(56);
    function sigBlock(x, w, lines) {
      var yy = ctx.y;
      ctx.page.drawLine({ start: { x: x, y: yy }, end: { x: x + w, y: yy }, thickness: 0.6, color: INK });
      yy -= 9.5;
      lines.forEach(function (ln, i) {
        drawText(ctx.page, ln, x, yy, { size: 7.6, font: i === 0 ? bold : font, color: i === 0 ? INK : SLATE });
        yy -= 9.5;
      });
      return yy;
    }
    var s1 = sigBlock(x0, 240, ['Contractor: ' + (con.name || '—'), 'By (signature)', 'Title: ____________________', 'Date: ____________']);
    var s2 = sigBlock(x0 + 286, 240, ['Received by Owner / Architect', 'By (signature)', 'Title: ____________________', 'Date: ____________']);
    ctx.y = Math.min(s1, s2) - 4;

    /* ---------- continuation sheet (G703-style) ---------- */
    var CM = 22, CW = PAGE_W - CM * 2;
    var cols = [
      { k: 'A', label: ['ITEM', 'NO.'], w: 22, align: 'left' },
      { k: 'B', label: ['DESCRIPTION OF WORK'], w: 126, align: 'left' },
      { k: 'C', label: ['SCHEDULED', 'VALUE'], w: 58, align: 'right' },
      { k: 'D', label: ['WORK COMPL.', 'PREVIOUS'], w: 62, align: 'right' },
      { k: 'E', label: ['WORK COMPL.', 'THIS PERIOD'], w: 58, align: 'right' },
      { k: 'F', label: ['MATERIALS', 'STORED'], w: 58, align: 'right' },
      { k: 'G', label: ['TOTAL COMPL.', '& STORED TO DATE'], w: 62, align: 'right' },
      { k: '%', label: ['%', 'COMPL.'], w: 28, align: 'right' },
      { k: 'H', label: ['BALANCE', 'TO FINISH'], w: 50, align: 'right' },
      { k: 'I', label: ['RETAINAGE'], w: 44, align: 'right' }
    ];

    function drawSovHeader() {
      var pg = ctx.page;
      var hh = 22;
      pg.drawRectangle({ x: CM, y: ctx.y - hh, width: CW, height: hh, color: BLUE });
      var x = CM;
      cols.forEach(function (col) {
        col.label.forEach(function (lab, i) {
          var ly = ctx.y - 8 - i * 7.4;
          if (col.align === 'left') drawText(pg, lab, x + 2, ly, { size: 5.8, font: bold, color: WHITE });
          else drawRight(pg, lab, x + col.w - 2, ly, { size: 5.8, font: bold, color: WHITE });
        });
        x += col.w;
      });
      ctx.y -= hh;
    }

    function addContinuationPage() {
      var pg = pdfDoc.addPage([PAGE_W, PAGE_H]);
      ctx.page = pg;
      ctx.y = PAGE_H - 30;
      drawText(pg, 'CONTINUATION SHEET', CM, ctx.y - 8, { size: 12, font: bold, color: BLUE });
      drawRight(pg, 'Application No. ' + (p.applicationNo || 1) + '  ·  Period ' + fmtDateShort(p.periodFrom) + ' – ' + fmtDateShort(p.periodTo), PAGE_W - CM, ctx.y - 8, { size: 7.6, font: bold, color: INK });
      drawText(pg, (p.name || 'Project') + (p.number ? ' (No. ' + p.number + ')' : '') + '  ·  Owner: ' + (p.ownerName || '—'), CM, ctx.y - 19, { size: 7.2, font: font, color: SLATE });
      ctx.y -= 26;
      drawSovHeader();
    }

    function rowBorders(yTop, yBot) {
      ctx.page.drawLine({ start: { x: CM, y: yBot }, end: { x: CM + CW, y: yBot }, thickness: 0.4, color: LIGHT });
      var x = CM;
      for (var i = 0; i < cols.length; i++) {
        ctx.page.drawLine({ start: { x: x, y: yTop }, end: { x: x, y: yBot }, thickness: 0.3, color: LIGHT });
        x += cols[i].w;
      }
      ctx.page.drawLine({ start: { x: x, y: yTop }, end: { x: x, y: yBot }, thickness: 0.3, color: LIGHT });
    }

    addContinuationPage();
    if (!c.lines.length) {
      drawText(ctx.page, 'No Schedule of Values lines.', CM + 4, ctx.y - 10, { size: 7.6, font: font, color: SLATE });
      ctx.y -= 16;
    }
    c.lines.forEach(function (l) {
      var descLines = wrapText(font, l.description || '', 6.9, cols[1].w - 5);
      var rh = Math.max(11, descLines.length * 7.8 + 3.5);
      if (ctx.y - rh < 44) addContinuationPage();
      var yTop = ctx.y;
      var x = CM;
      var vals = [l.itemNo, null, fmtMoney(l.C), fmtMoney(l.D), fmtMoney(l.E), fmtMoney(l.F), fmtMoney(l.G), fmtPct(l.pct), fmtMoney(l.H), fmtMoney(l.ret)];
      vals.forEach(function (v, i) {
        var col = cols[i];
        if (i === 1) {
          descLines.forEach(function (dl, di) {
            drawText(ctx.page, dl, x + 2.5, yTop - 8 - di * 7.8, { size: 6.9, font: font, color: INK });
          });
        } else if (i === 0) {
          drawText(ctx.page, v || '', x + 2, yTop - 8, { size: 6.9, font: bold, color: INK });
        } else {
          drawRight(ctx.page, v, x + col.w - 2.5, yTop - 8, { size: 6.9, font: font, color: INK });
        }
        x += col.w;
      });
      rowBorders(yTop, yTop - rh);
      ctx.y -= rh;
    });

    // grand total row
    if (ctx.y - 16 < 44) addContinuationPage();
    var yTop = ctx.y;
    ctx.page.drawRectangle({ x: CM, y: yTop - 15, width: CW, height: 15, color: BLUE });
    var totals = ['', 'GRAND TOTAL', fmtMoney(c.sumC), fmtMoney(c.sumD), fmtMoney(c.sumE), fmtMoney(c.sumF), fmtMoney(c.sumG), fmtPct(c.overallPct), fmtMoney(c.sumH), fmtMoney(c.sumRet)];
    var tx = CM;
    totals.forEach(function (v, i) {
      var col = cols[i];
      if (i === 0) { /* blank */ }
      else if (i === 1) drawText(ctx.page, v, tx + 2.5, yTop - 10.2, { size: 6.9, font: bold, color: WHITE });
      else drawRight(ctx.page, v, tx + col.w - 2.5, yTop - 10.2, { size: 6.9, font: bold, color: WHITE });
      tx += col.w;
    });
    ctx.y -= 15;
    ctx.y -= 8;
    ensure(20);
    var tieNote = Math.abs(c.tieDiff) <= 0.009
      ? 'Column C grand total ' + fmtMoney(c.sumC) + ' ties to Application Line 3, Contract Sum to Date (' + fmtMoney(c.L3) + ').'
      : 'Column C grand total ' + fmtMoney(c.sumC) + ' does NOT tie to Application Line 3 (' + fmtMoney(c.L3) + '); difference ' + fmtMoney(c.tieDiff) + '.';
    wrapText(font, tieNote + '   G = D + E + F · % = G ÷ C · H = C - G · I = retainage on completed work (' + fmtPct(c.workPct / 100) + ') and stored materials (' + fmtPct(c.storedPct / 100) + ').', 7, CW).forEach(function (ln) {
      drawText(ctx.page, ln, CM, ctx.y - 7, { size: 7, font: font, color: SLATE });
      ctx.y -= 8.6;
    });

    footerPages(pdfDoc, fonts, 'G702/G703-style form — not an official AIA document; not affiliated with or endorsed by The American Institute of Architects. Provided for convenience only; not legal advice.');
    return await pdfDoc.save();
  }

  /* ------------------------------------------------------------------ */
  /*  Lien waiver PDF (Letter)                                           */
  /* ------------------------------------------------------------------ */
  async function buildWaiverPdf(state, c) {
    var r = resolveWaiver(state, c);
    var ctxW = r.ctx;
    var pdfDoc = await PDFDocument.create();
    pdfDoc.registerFontkit(fontkit);
    var allText = r.title + '\n' + r.notice + '\n' + r.cite + '\n' + r.note + '\n' +
      r.fields.map(function (f) { return f.label + ' ' + f.value; }).join('\n') + '\n' +
      r.body.join('\n') + '\n' + r.exceptions.join('\n') + '\n' + JSON.stringify(ctxW);
    var fonts = await pickFonts(pdfDoc, allText);
    var font = fonts.font, bold = fonts.bold;
    var INK = rgb(0.06, 0.09, 0.16);
    var SLATE = rgb(0.39, 0.455, 0.545);
    var BLUE = rgb(0.114, 0.306, 0.847);
    var LIGHT = rgb(0.886, 0.91, 0.941);
    var M = 46, W = PAGE_W - M * 2;

    var ctx = { page: pdfDoc.addPage([PAGE_W, PAGE_H]), y: PAGE_H - 46 };
    ctx.page.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: BLUE });
    var wLogoUrl = activeLogo();
    var wLogoImg = wLogoUrl ? await embedLogoImage(pdfDoc, wLogoUrl) : null;
    if (wLogoImg) {
      var wlsc = Math.min(110 / (wLogoImg.width || 200), 26 / (wLogoImg.height || 60));
      var wliw = (wLogoImg.width || 200) * wlsc, wlih = (wLogoImg.height || 60) * wlsc;
      ctx.page.drawImage(wLogoImg, { x: M, y: PAGE_H - 46 - wlih + 2, width: wliw, height: wlih });
      ctx.y -= (wlih + 8);
    }

    function ensure(h) {
      if (ctx.y - h < 48) {
        ctx.page = pdfDoc.addPage([PAGE_W, PAGE_H]);
        ctx.y = PAGE_H - 46;
        ctx.page.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: BLUE });
      }
    }

    // title
    wrapText(bold, r.title, 12.5, W).forEach(function (ln) {
      ensure(16);
      drawCenter(ctx.page, ln, PAGE_W / 2, ctx.y - 12, { size: 12.5, font: bold, color: INK });
      ctx.y -= 15;
    });
    ctx.y -= 2;
    drawCenter(ctx.page, r.cite + (r.statutory ? ' · Statutory form' : ' · Standard form (non-statutory)'), PAGE_W / 2, ctx.y - 8, { size: 7.6, font: font, color: SLATE });
    ctx.y -= 11;
    if (r.url) {
      drawCenter(ctx.page, r.url, PAGE_W / 2, ctx.y - 7, { size: 6.4, font: font, color: SLATE });
      ctx.y -= 9;
    }
    ctx.y -= 4;

    // notice box
    if (r.notice) {
      var nl = wrapText(bold, r.notice, 7.6, W - 18);
      var boxH = nl.length * 9.2 + 11;
      ensure(boxH + 6);
      ctx.page.drawRectangle({ x: M, y: ctx.y - boxH, width: W, height: boxH, borderColor: INK, borderWidth: 1.2, color: rgb(1, 0.984, 0.925) });
      nl.forEach(function (ln, i) {
        drawText(ctx.page, ln, M + 9, ctx.y - 13 - i * 9.2, { size: 7.6, font: bold, color: INK });
      });
      ctx.y -= boxH + 9;
    }

    // fields (2 columns)
    var colW = (W - 18) / 2;
    for (var i = 0; i < r.fields.length; i += 2) {
      var f1 = r.fields[i], f2 = r.fields[i + 1];
      var v1 = wrapText(font, f1.value, 8.6, colW);
      var v2 = f2 ? wrapText(font, f2.value, 8.6, colW) : [];
      var rh = 10 + Math.max(v1.length, v2.length) * 9.6 + 4;
      ensure(rh);
      function drawField(f, lines, x) {
        if (!f) return;
        drawText(ctx.page, f.label.toUpperCase(), x, ctx.y - 7.5, { size: 6.4, font: bold, color: SLATE });
        lines.forEach(function (ln, k) {
          drawText(ctx.page, ln, x, ctx.y - 16 - k * 9.6, { size: 8.6, font: font, color: INK });
        });
        ctx.page.drawLine({ start: { x: x, y: ctx.y - rh + 3 }, end: { x: x + colW - 2, y: ctx.y - rh + 3 }, thickness: 0.4, color: LIGHT });
      }
      drawField(f1, v1, M);
      drawField(f2, v2, M + colW + 18);
      ctx.y -= rh;
    }
    ctx.y -= 6;

    // body paragraphs
    r.body.forEach(function (para) {
      var lines = wrapText(font, para, 8.5, W);
      ensure(lines.length * 10.2 + 5);
      lines.forEach(function (ln) {
        drawText(ctx.page, ln, M, ctx.y - 8.5, { size: 8.5, font: font, color: INK });
        ctx.y -= 10.2;
      });
      ctx.y -= 5;
    });

    // exceptions
    if (r.exceptions.length) {
      ensure(18);
      drawText(ctx.page, (r.exceptionsTitle || 'EXCEPTIONS').toUpperCase(), M, ctx.y - 8, { size: 8.2, font: bold, color: INK });
      ctx.y -= 13;
      r.exceptions.forEach(function (ex) {
        var lines = wrapText(font, ex, 8.3, W - 14);
        ensure(lines.length * 9.8 + 3);
        drawText(ctx.page, '•', M + 2, ctx.y - 8, { size: 8.3, font: font, color: INK });
        lines.forEach(function (ln) {
          drawText(ctx.page, ln, M + 12, ctx.y - 8, { size: 8.3, font: font, color: INK });
          ctx.y -= 9.8;
        });
        ctx.y -= 2;
      });
      ctx.y -= 4;
    }

    // signature block
    ensure(66);
    ctx.y -= 6;
    var lx = M, rx = M + W / 2 + 8;
    ctx.page.drawLine({ start: { x: lx, y: ctx.y }, end: { x: lx + W / 2 - 16, y: ctx.y }, thickness: 0.7, color: INK });
    ctx.page.drawLine({ start: { x: rx, y: ctx.y }, end: { x: rx + W / 2 - 16, y: ctx.y }, thickness: 0.7, color: INK });
    ctx.y -= 10;
    drawText(ctx.page, r.signatureLabel, lx, ctx.y, { size: 7.4, font: bold, color: INK });
    drawText(ctx.page, 'Date signed', rx, ctx.y, { size: 7.4, font: bold, color: INK });
    ctx.y -= 11;
    drawText(ctx.page, 'Name: ' + (ctxW.signerName || '____________________________'), lx, ctx.y, { size: 8, font: font, color: INK });
    drawText(ctx.page, 'Date: ' + fmtDateLong(effectiveWaiver(state, c).signDate), rx, ctx.y, { size: 8, font: font, color: INK });
    ctx.y -= 10.5;
    drawText(ctx.page, 'Title: ' + (ctxW.signerTitle || '____________________________'), lx, ctx.y, { size: 8, font: font, color: INK });
    drawText(ctx.page, 'Company: ' + (ctxW.claimant || '____________________'), rx, ctx.y, { size: 8, font: font, color: INK });
    ctx.y -= 10.5;
    if (ctxW.contractorAddress) drawText(ctx.page, 'Address: ' + ctxW.contractorAddress, lx, ctx.y, { size: 8, font: font, color: INK });
    ctx.y -= 8;

    // notary
    if (r.notary) {
      var notaryLines = [
        'State of ____________________   )',
        'County of ' + (ctxW.county || '__________________') + '   ) ss.',
        '',
        r.stateCode === 'MS'
          ? 'SWORN TO AND SUBSCRIBED BEFORE ME, this the ______ day of ________________, 20____.'
          : 'This instrument was acknowledged before me on this ______ day of ________________, 20____, by ' + (ctxW.signerName || '________________________________') + ', ' + (ctxW.signerTitle || 'title') + ', of ' + (ctxW.claimant || '________________________________') + '.',
        '',
        '____________________________________    Notary Public / Notarial officer',
        'My commission expires: ____________________        Seal:'
      ];
      var nh = notaryLines.length * 9.6 + 12;
      ensure(nh + 8);
      ctx.page.drawRectangle({ x: M, y: ctx.y - nh, width: W, height: nh, borderColor: SLATE, borderWidth: 0.7 });
      notaryLines.forEach(function (ln, k) {
        drawText(ctx.page, ln, M + 8, ctx.y - 12 - k * 9.6, { size: 7.8, font: font, color: INK });
      });
      ctx.y -= nh + 10;
    }

    // note
    if (r.note) {
      var noteLines = wrapText(font, r.note, 7.2, W - 12);
      var nbh = noteLines.length * 8.8 + 8;
      ensure(nbh + 6);
      ctx.page.drawRectangle({ x: M, y: ctx.y - nbh, width: W, height: nbh, color: rgb(0.945, 0.96, 0.98), borderColor: LIGHT, borderWidth: 0.5 });
      noteLines.forEach(function (ln, k) {
        drawText(ctx.page, ln, M + 6, ctx.y - 11 - k * 8.8, { size: 7.2, font: font, color: rgb(0.28, 0.34, 0.44) });
      });
      ctx.y -= nbh + 8;
    }

    // disclaimer
    var disc = WAIVER_DATA.disclaimer + ' Statutory citations checked ' + WAIVER_DATA.verified + '.';
    var dl2 = wrapText(font, disc, 6.6, W);
    ensure(dl2.length * 8 + 6);
    dl2.forEach(function (ln) {
      drawText(ctx.page, ln, M, ctx.y - 7, { size: 6.6, font: font, color: SLATE });
      ctx.y -= 8;
    });

    footerPages(pdfDoc, fonts, 'Lien waiver template — not legal advice. Confirm the cited statute and wording before signing.');
    return await pdfDoc.save();
  }

  /* ------------------------------------------------------------------ */
  /*  Excel, CSV, JSON                                                   */
  /* ------------------------------------------------------------------ */
  function buildXlsxWorkbook(state, c) {
    var p = state.project;
    var wb = XLSX.utils.book_new();

    /* ---- Schedule of Values ---- */
    var n = state.lines.length;
    var firstRow = 7;
    var lastRow = firstRow + Math.max(n, 1) - 1;
    var totRow = lastRow + 1;
    var aoa = [];
    aoa.push(['SCHEDULE OF VALUES — CONTINUATION SHEET (G703-style)']);
    aoa.push(['Project', p.name, '', 'Application No.', p.applicationNo, '', 'Period', fmtDateShort(p.periodFrom) + ' – ' + fmtDateShort(p.periodTo)]);
    aoa.push(['Owner', p.ownerName, '', 'Contract sum to date (Line 3)', { t: 'n', v: c.L3 }, '', 'Retainage % — completed work', { t: 'n', v: c.workPct }, '', 'Retainage % — stored materials', { t: 'n', v: c.storedPct }]);
    aoa.push(['Contractor', p.contractor.name || '', '', 'SOV total (Column C)', (n ? { t: 'n', f: 'SUM(C' + firstRow + ':C' + lastRow + ')' } : { t: 'n', v: 0 }), '', 'SOV minus Line 3 (should be 0)', (n ? { t: 'n', f: 'E4-E3' } : { t: 'n', v: c.tieDiff })]);
    aoa.push([]);
    aoa.push(['A: Item No.', 'B: Description of Work', 'C: Scheduled Value', 'D: Work Completed — Previous', 'E: Work Completed — This Period', 'F: Materials Presently Stored', 'G: Total Completed & Stored to Date', 'H: % Complete', 'I: Balance to Finish', 'J: Retainage (K + L)', 'K: Retainage on Work (D + E)', 'L: Retainage on Stored (F)']);
    state.lines.forEach(function (l, i) {
      var r = firstRow + i;
      aoa.push([
        l.itemNo, l.description, num(l.scheduledValue), num(l.prevD), num(l.e), num(l.f),
        { t: 'n', f: 'D' + r + '+E' + r + '+F' + r },
        { t: 'n', f: 'IF(C' + r + '>0,G' + r + '/C' + r + ',0)' },
        { t: 'n', f: 'C' + r + '-G' + r },
        { t: 'n', f: 'K' + r + '+L' + r },
        { t: 'n', f: '(D' + r + '+E' + r + ')*$H$3/100' },
        { t: 'n', f: 'F' + r + '*$K$3/100' }
      ]);
    });
    if (n) {
      aoa.push(['', 'GRAND TOTAL',
        { t: 'n', f: 'SUM(C' + firstRow + ':C' + lastRow + ')' },
        { t: 'n', f: 'SUM(D' + firstRow + ':D' + lastRow + ')' },
        { t: 'n', f: 'SUM(E' + firstRow + ':E' + lastRow + ')' },
        { t: 'n', f: 'SUM(F' + firstRow + ':F' + lastRow + ')' },
        { t: 'n', f: 'SUM(G' + firstRow + ':G' + lastRow + ')' },
        { t: 'n', f: 'IF(C' + totRow + '>0,G' + totRow + '/C' + totRow + ',0)' },
        { t: 'n', f: 'SUM(I' + firstRow + ':I' + lastRow + ')' },
        { t: 'n', f: 'SUM(J' + firstRow + ':J' + lastRow + ')' },
        { t: 'n', f: 'SUM(K' + firstRow + ':K' + lastRow + ')' },
        { t: 'n', f: 'SUM(L' + firstRow + ':L' + lastRow + ')' }
      ]);
    } else {
      aoa.push(['', 'GRAND TOTAL', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    }
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    var moneyCols = ['C', 'D', 'E', 'F', 'G', 'I', 'J', 'K', 'L'];
    for (var rr = firstRow; rr <= totRow; rr++) {
      moneyCols.forEach(function (col) {
        var cell = ws[col + rr];
        if (cell && (cell.t === 'n')) cell.z = '"$"#,##0.00';
      });
      var hc = ws['H' + rr];
      if (hc && hc.t === 'n') hc.z = '0.00%';
    }
    ws['!cols'] = [{ wch: 8 }, { wch: 40 }, { wch: 13 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 15 }, { wch: 9 }, { wch: 13 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 11 } }];
    XLSX.utils.book_append_sheet(wb, ws, 'Schedule of Values');

    /* ---- Change Orders ---- */
    var coCount = state.coLog.length;
    var coAoa = [];
    coAoa.push(['CHANGE ORDER LOG']);
    coAoa.push([]);
    coAoa.push(['No.', 'Description', 'Date', 'Status', 'Amount']);
    state.coLog.forEach(function (co) {
      coAoa.push([co.number, co.description, co.date, co.status, num(co.amount)]);
    });
    var coTotRow = 4 + coCount;
    if (coCount) {
      coAoa.push(['', 'TOTAL APPROVED (Line 2)', '', '', { t: 'n', f: 'SUMIF(D4:D' + (3 + coCount) + ',"approved",E4:E' + (3 + coCount) + ')' }]);
      coAoa.push(['', 'TOTAL PENDING (excluded)', '', '', { t: 'n', f: 'SUMIF(D4:D' + (3 + coCount) + ',"pending",E4:E' + (3 + coCount) + ')' }]);
    } else {
      coAoa.push(['', 'TOTAL APPROVED (Line 2)', '', '', 0]);
      coAoa.push(['', 'TOTAL PENDING (excluded)', '', '', 0]);
    }
    var coWs = XLSX.utils.aoa_to_sheet(coAoa);
    for (var cr = 4; cr <= coTotRow + 1; cr++) {
      var cc = coWs['E' + cr];
      if (cc && cc.t === 'n') cc.z = '"$"#,##0.00';
    }
    coWs['!cols'] = [{ wch: 10 }, { wch: 44 }, { wch: 12 }, { wch: 11 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, coWs, 'Change Orders');

    /* ---- Summary ---- */
    var sumAoa = [];
    sumAoa.push(['APPLICATION FOR PAYMENT — SUMMARY (G702-style)']);
    sumAoa.push(['Project', p.name, '', 'Owner', p.ownerName, '', 'Application No.', p.applicationNo]);
    sumAoa.push(['Period', fmtDateShort(p.periodFrom) + ' – ' + fmtDateShort(p.periodTo), '', 'Contractor', p.contractor.name || '']);
    sumAoa.push([]);
    sumAoa.push(['Line', 'Description', 'Amount (USD)', 'How it is calculated']);
    sumAoa.push(['1', 'Original contract sum', { t: 'n', v: c.L1 }, 'Input']);
    sumAoa.push(['2', 'Net change by approved change orders', { t: 'n', f: "'Change Orders'!E" + coTotRow }, 'Change Orders sheet']);
    sumAoa.push(['3', 'Contract sum to date', { t: 'n', f: 'C6+C7' }, 'Line 1 + Line 2']);
    sumAoa.push(['4', 'Total completed and stored to date', { t: 'n', f: "'Schedule of Values'!G" + totRow }, 'Column G total']);
    sumAoa.push(['5a', 'Retainage — completed work', { t: 'n', f: "'Schedule of Values'!K" + totRow }, 'Column K total']);
    sumAoa.push(['5b', 'Retainage — stored materials', { t: 'n', f: "'Schedule of Values'!L" + totRow }, 'Column L total']);
    sumAoa.push(['5', 'Total retainage', { t: 'n', f: 'C10+C11' }, '5a + 5b']);
    sumAoa.push(['6', 'Total earned less retainage', { t: 'n', f: 'C9-C12' }, 'Line 4 - Line 5']);
    sumAoa.push(['7', 'Less previous certificates for payment', { t: 'n', v: c.L7 }, 'Input (carried from previous Line 6)']);
    sumAoa.push(['8', 'CURRENT PAYMENT DUE', { t: 'n', f: 'C13-C14' }, 'Line 6 - Line 7']);
    sumAoa.push(['9', 'Balance to finish, including retainage', { t: 'n', f: 'C8-C13' }, 'Line 3 - Line 6']);
    var sumWs = XLSX.utils.aoa_to_sheet(sumAoa);
    for (var sr = 6; sr <= 16; sr++) {
      var sc = sumWs['C' + sr];
      if (sc && sc.t === 'n') sc.z = '"$"#,##0.00';
    }
    sumWs['!cols'] = [{ wch: 6 }, { wch: 42 }, { wch: 16 }, { wch: 34 }];
    XLSX.utils.book_append_sheet(wb, sumWs, 'Pay App Summary');

    /* ---- Lien waiver text ---- */
    var rw = resolveWaiver(state, c);
    var waAoa = [];
    waAoa.push([rw.title]);
    waAoa.push([rw.cite + (rw.statutory ? ' — statutory form' : ' — standard form (non-statutory)')]);
    if (rw.notice) { waAoa.push([]); waAoa.push([rw.notice]); }
    waAoa.push([]);
    rw.fields.forEach(function (f) { waAoa.push([f.label + ':', f.value]); });
    waAoa.push([]);
    rw.body.forEach(function (b) { waAoa.push([b]); });
    if (rw.exceptions.length) {
      waAoa.push([]);
      waAoa.push([rw.exceptionsTitle || 'Exceptions']);
      rw.exceptions.forEach(function (ex) { waAoa.push(['• ' + ex]); });
    }
    waAoa.push([]);
    waAoa.push([rw.signatureLabel + ': __________________________    Date: ' + fmtDateLong(effectiveWaiver(state, c).signDate)]);
    if (rw.note) { waAoa.push([]); waAoa.push([rw.note]); }
    waAoa.push([]);
    waAoa.push([WAIVER_DATA.disclaimer + ' Citations checked ' + WAIVER_DATA.verified + '.']);
    var waWs = XLSX.utils.aoa_to_sheet(waAoa);
    waWs['!cols'] = [{ wch: 110 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, waWs, 'Lien Waiver');

    return wb;
  }

  function csvCell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function buildSovCsv(state, c) {
    var rows = [];
    rows.push(['Item No', 'Description', 'Scheduled Value', 'Work Completed Previous', 'Work Completed This Period', 'Materials Stored', 'Total Completed & Stored to Date', '% Complete', 'Balance to Finish', 'Retainage']);
    c.lines.forEach(function (l) {
      rows.push([l.itemNo, l.description, fmtMoneyCsv(l.C), fmtMoneyCsv(l.D), fmtMoneyCsv(l.E), fmtMoneyCsv(l.F), fmtMoneyCsv(l.G), fmtPctCsv(l.pct), fmtMoneyCsv(l.H), fmtMoneyCsv(l.ret)]);
    });
    rows.push(['', 'GRAND TOTAL', fmtMoneyCsv(c.sumC), fmtMoneyCsv(c.sumD), fmtMoneyCsv(c.sumE), fmtMoneyCsv(c.sumF), fmtMoneyCsv(c.sumG), fmtPctCsv(c.overallPct), fmtMoneyCsv(c.sumH), fmtMoneyCsv(c.sumRet)]);
    return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }

  function downloadBlob(data, filename, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function baseName() {
    if (S.project.number) return safeFileName(S.project.number) + '-App' + (S.project.applicationNo || 1);
    return safeFileName((S.project.name || 'PayApplication').slice(0, 30)) + '-App' + (S.project.applicationNo || 1);
  }
  function payAppFileName() { return 'PayApplication-' + baseName() + '.pdf'; }
  function waiverFileName() { return 'LienWaiver-' + S.waiver.state + '-' + S.waiver.type + '-App' + (S.project.applicationNo || 1) + '.pdf'; }
  function xlsxFileName() { return 'PayApplication-' + baseName() + '.xlsx'; }
  function csvFileName() { return 'ScheduleOfValues-' + baseName() + '.csv'; }
  function jsonFileName() { return 'PayAppOrbit-' + baseName() + '.json'; }

  function exportJson() {
    var payload = { app: 'PayAppOrbit', version: 1, exportedAt: new Date().toISOString(), state: S };
    downloadBlob(JSON.stringify(payload, null, 2), jsonFileName(), 'application/json');
    toast('JSON backup downloaded.');
  }

  function importJsonText(text) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { toast('That file is not valid JSON.', true); return false; }
    if (!obj || obj.app !== 'PayAppOrbit' || !obj.state) { toast('That file is not a PayAppOrbit backup.', true); return false; }
    S = normalizeState(obj.state);
    fullRender();
    toast('Project restored from backup.');
    return true;
  }

  /* ------------------------------------------------------------------ */
  /*  Actions                                                            */
  /* ------------------------------------------------------------------ */
  function nextItemNo(state) {
    var max = 0, used = {};
    state.lines.forEach(function (l) {
      var s = String(l.itemNo || '').trim();
      used[s.toUpperCase()] = true;
      var m = /^\d+$/.exec(s);
      if (m) max = Math.max(max, parseInt(s, 10));
    });
    var n = max + 1;
    while (used[String(n)]) n++;
    return String(n);
  }
  function nextCoNumber(state) {
    var max = 0;
    state.coLog.forEach(function (co) {
      var m = /(\d+)\s*$/.exec(co.number || '');
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return 'CO-' + pad2(max + 1);
  }

  function addLine() {
    S.lines.push(newLine({ itemNo: nextItemNo(S), description: '', scheduledValue: 0, prevD: 0, e: 0, f: 0 }));
    renderSovList();
    refresh();
  }

  function addCo() {
    S.coLog.push({ id: uid(), number: nextCoNumber(S), description: '', amount: 0, date: todayISO(), status: 'approved' });
    syncCoLines(S);
    renderCoList();
    renderSovList();
    refresh();
  }

  function doRollover() {
    var c = computeState(S);
    var errs = validateState(S, c).filter(function (i) { return i.level === 'err'; });
    if (errs.length && !window.confirm('There ' + (errs.length === 1 ? 'is 1 validation error' : 'are ' + errs.length + ' validation errors') + ' in this application. Create the next application anyway?')) return;
    var p = S.project;
    S.history.push({
      id: uid(), applicationNo: p.applicationNo, periodFrom: p.periodFrom, periodTo: p.periodTo, appDate: p.appDate,
      savedAt: new Date().toISOString(),
      project: deepClone(S.project), lines: deepClone(S.lines), coLog: deepClone(S.coLog), waiver: deepClone(S.waiver)
    });
    S.lines = S.lines.map(function (l) {
      return {
        id: l.id, itemNo: l.itemNo, description: l.description, scheduledValue: num(l.scheduledValue),
        prevD: round2(num(l.prevD) + num(l.e)), e: 0, f: num(l.f), coId: l.coId || null
      };
    });
    var newFrom = addDays(p.periodTo, 1);
    var newTo = addMonths(p.periodTo, 1);
    var oldPeriodTo = p.periodTo;
    p.prevEarned = c.L6;
    p.applicationNo = Math.max(1, Math.floor(num(p.applicationNo) || 1)) + 1;
    p.periodFrom = newFrom;
    p.periodTo = newTo;
    p.appDate = todayISO();
    if (!S.waiver.throughDate || S.waiver.throughDate === oldPeriodTo) S.waiver.throughDate = p.periodTo;
    setFormFromState();
    renderSovList();
    renderCoList();
    renderHistory();
    refresh();
    toast('Application #' + p.applicationNo + ' created — previous work completed and certificates carried forward.');
  }

  function loadHistory(id) {
    var h = null;
    for (var i = 0; i < S.history.length; i++) { if (S.history[i].id === id) { h = S.history[i]; break; } }
    if (!h) return;
    if (!window.confirm('Load Application #' + h.applicationNo + ' into the editor? The current application will be replaced.')) return;
    var hist = S.history;
    S = normalizeState({ project: deepClone(h.project), lines: deepClone(h.lines), coLog: deepClone(h.coLog), waiver: deepClone(h.waiver), history: hist });
    fullRender();
    toast('Application #' + h.applicationNo + ' loaded into the editor.');
  }

  async function historyPdf(id) {
    var h = null;
    for (var i = 0; i < S.history.length; i++) { if (S.history[i].id === id) { h = S.history[i]; break; } }
    if (!h) return;
    var snap = normalizeState({ project: deepClone(h.project), lines: deepClone(h.lines), coLog: deepClone(h.coLog), waiver: deepClone(h.waiver), history: [] });
    var sc = computeState(snap);
    var bytes = await buildPayAppPdf(snap, sc);
    downloadBlob(bytes, 'PayApplication-App' + h.applicationNo + '.pdf', 'application/pdf');
    track('pdf_export', { kind: 'pay_app', archived: true, pro: isPro() });
    toast('Archived application #' + h.applicationNo + ' PDF downloaded.');
  }

  async function downloadCurrentPdf() {
    var c = computeState(S);
    if (MODE === 'pay') {
      var errs = validateState(S, c).filter(function (i) { return i.level === 'err'; });
      if (errs.length && !window.confirm('There ' + (errs.length === 1 ? 'is 1 validation error' : 'are ' + errs.length + ' validation errors') + '. Download the pay application PDF anyway?')) return;
      var bytes = await buildPayAppPdf(S, c);
      downloadBlob(bytes, payAppFileName(), 'application/pdf');
      track('pdf_export', { kind: 'pay_app', pro: isPro() });
      toast('Pay application PDF downloaded.');
    } else {
      var bytes2 = await buildWaiverPdf(S, c);
      downloadBlob(bytes2, waiverFileName(), 'application/pdf');
      track('pdf_export', { kind: 'lien_waiver', pro: isPro() });
      toast('Lien waiver PDF downloaded.');
    }
  }

  function downloadXlsx() {
    var c = computeState(S);
    var wb = buildXlsxWorkbook(S, c);
    XLSX.writeFile(wb, xlsxFileName());
    toast('Excel workbook downloaded.');
  }

  function downloadCsv() {
    var c = computeState(S);
    downloadBlob(buildSovCsv(S, c), csvFileName(), 'text/csv;charset=utf-8');
    toast('Schedule of Values CSV downloaded.');
  }

  /* ------------------------------------------------------------------ */
  /*  Form events                                                        */
  /* ------------------------------------------------------------------ */
  function onProjectInput(e) {
    var el = e.target;
    var id = el.id;
    if (INPUT_MAP[id]) {
      var key = INPUT_MAP[id];
      if (NUMERIC_PROJECT[key]) {
        if (key === 'applicationNo') S.project[key] = Math.max(1, Math.floor(num(el.value) || 1));
        else S.project[key] = num(el.value);
      } else {
        S.project[key] = el.value;
      }
    } else if (CON_MAP[id]) {
      S.project.contractor[CON_MAP[id]] = el.value;
    } else return;
    refresh();
  }

  function onWaiverInput(e) {
    var el = e.target;
    var id = el.id;
    if (id === 'waiverState') { S.waiver.state = el.value; renderWaiverInfo(); refresh(); return; }
    if (id === 'waiverType') { S.waiver.type = el.value; renderWaiverInfo(); refresh(); return; }
    var k = WAIVER_MAP[id];
    if (!k) return;
    if (k === 'amount') { S.waiver.autoAmount = false; S.waiver.amount = num(el.value); }
    else if (k === 'retainage') { S.waiver.autoRetainage = false; S.waiver.retainage = num(el.value); }
    else if (k === 'disputed') S.waiver.disputed = num(el.value);
    else S.waiver[k] = el.value;
    refresh();
  }

  function onSovInput(e) {
    var el = e.target;
    var f = el.getAttribute && el.getAttribute('data-f');
    if (!f) return;
    var row = el.closest ? el.closest('.sov-line') : null;
    if (!row) return;
    var id = row.getAttribute('data-id');
    var line = null;
    for (var i = 0; i < S.lines.length; i++) { if (S.lines[i].id === id) { line = S.lines[i]; break; } }
    if (!line) return;
    if (f === 'itemNo' || f === 'description') line[f] = el.value;
    else line[f] = num(el.value);
    refresh();
  }

  function onSovClick(e) {
    var btn = e.target.closest ? e.target.closest('[data-act="del"]') : null;
    if (!btn) return;
    var row = btn.closest('.sov-line');
    var id = row.getAttribute('data-id');
    var line = null;
    for (var i = 0; i < S.lines.length; i++) { if (S.lines[i].id === id) { line = S.lines[i]; break; } }
    if (!line) return;
    if (line.coId) { toast('This line comes from a change order. Remove the change order instead.', true); return; }
    S.lines = S.lines.filter(function (l) { return l.id !== id; });
    renderSovList();
    refresh();
  }

  function updateLinkedLineInputs() {
    S.coLog.forEach(function (co) {
      var l = null;
      for (var i = 0; i < S.lines.length; i++) { if (S.lines[i].coId === co.id) { l = S.lines[i]; break; } }
      if (!l) return;
      var row = document.querySelector('.sov-line[data-id="' + l.id + '"]');
      if (!row) return;
      var a = row.querySelector('input[data-f="itemNo"]'); if (a) a.value = l.itemNo;
      var b = row.querySelector('input[data-f="description"]'); if (b) b.value = l.description;
      var c2 = row.querySelector('input[data-f="scheduledValue"]'); if (c2) c2.value = l.scheduledValue;
    });
  }

  function onCoEvent(e) {
    var el = e.target;
    var f = el.getAttribute && el.getAttribute('data-f');
    if (!f) return;
    if (e.type === 'input' && el.tagName === 'SELECT') return;
    if (e.type === 'change' && el.tagName !== 'SELECT') return;
    var row = el.closest ? el.closest('.co-line') : null;
    if (!row) return;
    var id = row.getAttribute('data-id');
    var co = null;
    for (var i = 0; i < S.coLog.length; i++) { if (S.coLog[i].id === id) { co = S.coLog[i]; break; } }
    if (!co) return;
    if (f === 'number' || f === 'description' || f === 'date') co[f] = el.value;
    else if (f === 'status') co.status = el.value === 'pending' ? 'pending' : 'approved';
    else if (f === 'amount') co.amount = num(el.value);
    syncCoLines(S);
    if (f === 'status') {
      renderSovList();
      renderCoList();
    } else {
      updateLinkedLineInputs();
    }
    refresh();
  }

  function onCoClick(e) {
    var btn = e.target.closest ? e.target.closest('[data-act="del-co"]') : null;
    if (!btn) return;
    var row = btn.closest('.co-line');
    var id = row.getAttribute('data-id');
    S.coLog = S.coLog.filter(function (c) { return c.id !== id; });
    syncCoLines(S);
    renderCoList();
    renderSovList();
    refresh();
  }

  function onHistoryClick(e) {
    var btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    var row = btn.closest('.history-row');
    if (!row) return;
    var id = row.getAttribute('data-hid');
    var act = btn.getAttribute('data-act');
    if (act === 'hist-pdf') historyPdf(id);
    else if (act === 'hist-load') loadHistory(id);
  }

  function setMobileTab(tab) {
    var ws = $('workspace');
    if (!ws) return;
    ws.setAttribute('data-tab', tab);
    $('tabEdit').classList.toggle('active', tab === 'edit');
    $('tabPreview').classList.toggle('active', tab === 'preview');
    $('tabEdit').setAttribute('aria-pressed', tab === 'edit' ? 'true' : 'false');
    $('tabPreview').setAttribute('aria-pressed', tab === 'preview' ? 'true' : 'false');
  }

  function setMode(mode) {
    MODE = mode === 'waiver' ? 'waiver' : 'pay';
    $('modePay').setAttribute('aria-pressed', MODE === 'pay' ? 'true' : 'false');
    $('modeWaiver').setAttribute('aria-pressed', MODE === 'waiver' ? 'true' : 'false');
    $('payPanel').hidden = MODE !== 'pay';
    $('waiverPanel').hidden = MODE !== 'waiver';
    $('downloadXlsxBtn').hidden = MODE !== 'pay';
    $('downloadCsvBtn').hidden = MODE !== 'pay';
    var label = MODE === 'pay' ? 'Download pay app PDF' : 'Download waiver PDF';
    $('downloadPdfBtn').textContent = label;
    $('downloadBtnBottom').textContent = label;
    $('previewTitle').textContent = MODE === 'pay' ? 'Live preview — Application for Payment' : 'Live preview — Lien Waiver';
    $('previewHint').textContent = MODE === 'pay' ? 'Letter · vector PDF · no watermark' : 'Letter · statutory format · no watermark';
    renderPreview(CURRENT || computeState(S));
    setMobileTab('edit');
  }

  function populateStates() {
    var sel = $('waiverState');
    var codes = Object.keys(WAIVER_DATA.states).sort(function (a, b) {
      return WAIVER_DATA.states[a].name.localeCompare(WAIVER_DATA.states[b].name);
    });
    sel.innerHTML = codes.map(function (code) {
      var st = WAIVER_DATA.states[code];
      return '<option value="' + code + '">' + esc(st.name) + (st.statutory ? ' — statutory forms' : '') + '</option>';
    }).join('');
    var psel = $('proPacketStates');
    if (psel) {
      psel.innerHTML = codes.map(function (code) {
        var st = WAIVER_DATA.states[code];
        return '<option value="' + code + '">' + esc(code + ' — ' + st.name) + (st.statutory ? ' (statutory)' : '') + '</option>';
      }).join('');
      for (var i = 0; i < psel.options.length; i++) {
        if (psel.options[i].value === 'CA') psel.options[i].selected = true;
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Init                                                               */
  /* ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ */
  /*  Pro: local project library, company logo, waiver packet ZIP       */
  /* ------------------------------------------------------------------ */
  function isPro() {
    return !!(window.PayAppPro && window.PayAppPro.isActive());
  }
  function readJson(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  /* ---------- local ZIP writer (Store/Deflate, no dependencies) ---------- */
  var CRC_TABLE = null;
  function crcTable() {
    if (CRC_TABLE) return CRC_TABLE;
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    CRC_TABLE = table;
    return table;
  }
  function crc32(bytes) {
    var table = crcTable();
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xFF];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function dosDateTime(d) {
    var time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
    var date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time: time, date: date };
  }
  async function deflateRaw(bytes) {
    if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return null;
    try {
      var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (e) { return null; }
  }
  async function buildZip(entries) {
    var encoder = new TextEncoder();
    var stamp = dosDateTime(new Date());
    var parts = [], central = [], offset = 0;
    for (var i = 0; i < entries.length; i++) {
      var nameBytes = encoder.encode(entries[i].name);
      var raw = entries[i].data;
      var crc = crc32(raw);
      var method = 0, payload = raw;
      if (raw.length > 512) {
        var deflated = await deflateRaw(raw);
        if (deflated && deflated.length < raw.length) { method = 8; payload = deflated; }
      }
      var local = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, method, true);
      lv.setUint16(10, stamp.time, true);
      lv.setUint16(12, stamp.date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, payload.length, true);
      lv.setUint32(22, raw.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      parts.push(local, payload);

      var cd = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, method, true);
      cv.setUint16(12, stamp.time, true);
      cv.setUint16(14, stamp.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, payload.length, true);
      cv.setUint32(24, raw.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);
      offset += local.length + payload.length;
    }
    var centralSize = 0;
    for (var j = 0; j < central.length; j++) centralSize += central[j].length;
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    var total = offset + centralSize + eocd.length;
    var out = new Uint8Array(total);
    var pos = 0;
    for (var p = 0; p < parts.length; p++) { out.set(parts[p], pos); pos += parts[p].length; }
    for (var q = 0; q < central.length; q++) { out.set(central[q], pos); pos += central[q].length; }
    out.set(eocd, pos);
    return out;
  }

  /* ---------- company logo (Pro) ---------- */
  function proBrand() {
    var b = readJson(PRO_BRAND_KEY, null);
    if (b && typeof b.logo === 'string' && /^data:image\/(png|jpe?g);base64,/i.test(b.logo)) return b;
    return { logo: '' };
  }
  function activeLogo() {
    if (!isPro()) return '';
    return proBrand().logo || '';
  }
  function dataUrlToBytes(dataUrl) {
    var m = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/.exec(String(dataUrl || ''));
    if (!m) return null;
    try {
      var bin = atob(m[1]);
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch (e) { return null; }
  }
  async function embedLogoImage(pdfDoc, dataUrl) {
    var bytes = dataUrlToBytes(dataUrl);
    if (!bytes) return null;
    try {
      return /^data:image\/png/i.test(dataUrl) ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
    } catch (e) { return null; }
  }
  function renderLogoPreview() {
    var img = $('proLogoPreview');
    var hint = $('proLogoHint');
    var b = proBrand();
    if (img) {
      if (b.logo) { img.src = b.logo; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    }
    if (hint) {
      hint.textContent = !isPro()
        ? 'Company logo is part of Pro — activate a license to upload a logo for your PDFs.'
        : (b.logo ? 'Logo saved in this browser. It is drawn on the pay application and lien waiver PDFs.' : 'Upload a PNG or JPG logo (max 1 MB).');
    }
  }
  function setProLogoFromFile(file) {
    if (!file) return;
    if (!isPro()) { toast('Company logo is a Pro feature. Activate a license to use it.', true); track('pro_gate_click', { feature: 'logo' }); if (window.PayAppPro) window.PayAppPro.openModal(); return; }
    if (!/^image\/(png|jpeg)$/i.test(file.type) || file.size > 1024 * 1024) { toast('Use a PNG or JPG logo under 1 MB.', true); return; }
    var reader = new FileReader();
    reader.onload = function () {
      writeJson(PRO_BRAND_KEY, { logo: String(reader.result || '') });
      renderLogoPreview();
      toast('Company logo saved in this browser.');
    };
    reader.onerror = function () { toast('Could not read that image.', true); };
    reader.readAsDataURL(file);
  }
  function clearProLogo() {
    writeJson(PRO_BRAND_KEY, { logo: '' });
    renderLogoPreview();
    toast('Company logo removed.');
  }

  /* ---------- project library (Pro) ---------- */
  function readLibrary() {
    var arr = readJson(PRO_PROJECTS_KEY, []);
    return Array.isArray(arr) ? arr.filter(function (e) { return e && e.id && e.state; }) : [];
  }
  function renderLibrary() {
    var host = $('proProjectList');
    var list = readLibrary();
    if (host) {
      host.innerHTML = list.map(function (e) {
        return '<div class="pro-item" data-lib-id="' + esc(e.id) + '"><div><strong>' + esc(e.name || 'Untitled project') +
          '</strong><br><span class="small">App #' + (e.applicationNo || 1) + ' · saved ' + esc(String(e.savedAt || '').slice(0, 16).replace('T', ' ')) +
          '</span></div><div class="inline-actions"><button type="button" class="btn-secondary btn-sm" data-lib-load="' + esc(e.id) + '">Load</button>' +
          '<button type="button" class="btn-ghost btn-sm" data-lib-del="' + esc(e.id) + '">Delete</button></div></div>';
      }).join('');
    }
    var empty = $('proProjectEmpty');
    if (empty) empty.hidden = list.length > 0;
    var hint = $('proLibraryHint');
    if (hint) {
      hint.textContent = isPro()
        ? 'Pro active — unlimited saved projects (' + list.length + ' saved).'
        : 'Free saves 1 project slot (' + list.length + ' of 1 used). Pro unlocks unlimited saved projects, company logo and waiver packets.';
    }
  }
  function saveLibraryEntry() {
    var list = readLibrary();
    if (!isPro() && list.length >= 1) {
      toast('Free saves 1 project slot. Unlock Pro for unlimited saved projects.', true);
      track('pro_gate_click', { feature: 'project_library' });
      if (window.PayAppPro) window.PayAppPro.openModal();
      return;
    }
    var name = ($('proProjectName') && $('proProjectName').value || '').trim() || S.project.name || 'Untitled project';
    list.unshift({
      id: uid(), name: name, applicationNo: S.project.applicationNo || 1,
      savedAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(S))
    });
    if (list.length > 200) list = list.slice(0, 200);
    writeJson(PRO_PROJECTS_KEY, list);
    if ($('proProjectName')) $('proProjectName').value = '';
    renderLibrary();
    toast('Project saved to the local library: ' + name);
  }
  function loadLibraryEntry(id) {
    var list = readLibrary(), e = null;
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { e = list[i]; break; } }
    if (!e) return;
    if (!window.confirm('Load the saved project "' + (e.name || 'Untitled') + '"? The current project in the editor will be replaced.')) return;
    S = normalizeState(e.state);
    fullRender();
    toast('Project loaded: ' + (e.name || 'Untitled') + '.');
  }
  function deleteLibraryEntry(id) {
    var list = readLibrary().filter(function (e) { return e.id !== id; });
    writeJson(PRO_PROJECTS_KEY, list);
    renderLibrary();
    toast('Saved project removed from the library.');
  }

  /* ---------- waiver packet ZIP (Pro) ---------- */
  function selectedPacketStates() {
    var sel = $('proPacketStates');
    if (!sel) return [];
    return Array.prototype.filter.call(sel.options, function (o) { return o.selected; }).map(function (o) { return o.value; });
  }
  async function buildWaiverPacketZip() {
    if (!isPro()) {
      toast('Multi-state waiver packets are a Pro feature. Activate a license to build one.', true);
      track('pro_gate_click', { feature: 'waiver_packet' });
      if (window.PayAppPro) window.PayAppPro.openModal();
      return;
    }
    var states = selectedPacketStates();
    if (!states.length) { toast('Select at least one state for the waiver packet.', true); return; }
    var type = ($('proPacketType') && $('proPacketType').value) || S.waiver.type;
    var btn = $('proPacketBtn');
    if (btn) btn.disabled = true;
    try {
      var entries = [];
      for (var i = 0; i < states.length; i++) {
        var tmp = JSON.parse(JSON.stringify(S));
        tmp.waiver.state = states[i];
        tmp.waiver.type = type;
        var tc = computeState(tmp);
        var bytes = await buildWaiverPdf(tmp, tc);
        entries.push({ name: 'LienWaiver-' + states[i] + '-' + type + '.pdf', data: bytes });
      }
      var note = 'PayAppOrbit lien waiver packet\nProject: ' + (S.project.name || '') + '\nApplication No: ' + (S.project.applicationNo || 1) +
        '\nWaiver type: ' + type + '\nStates: ' + states.join(', ') + '\nGenerated: ' + new Date().toISOString() +
        '\n\nEach waiver PDF was generated locally in the browser. Not legal advice — confirm the cited statute and wording before signing.\n';
      entries.push({ name: 'waiver-packet.txt', data: new TextEncoder().encode(note) });
      var zipBytes = await buildZip(entries);
      downloadBlob(zipBytes, 'payapporbit-waivers.zip', 'application/zip');
      toast('Waiver packet ZIP downloaded — ' + states.length + ' ' + (states.length === 1 ? 'state' : 'states') + '.');
    } catch (e) {
      console.error(e);
      toast('Could not build the waiver packet: ' + e.message, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function applyProFeatures() {
    renderLibrary();
    renderLogoPreview();
    var hint = $('proPacketHint');
    if (hint) hint.textContent = isPro()
      ? 'Pro active — select one or more states and build the ZIP packet.'
      : 'Select one or more states. Multi-state ZIP packets are part of Pro — the free tool keeps unlimited single waivers.';
  }

  function bindEvents() {
    // nav
    var nt = $('navToggle');
    if (nt) nt.addEventListener('click', function () {
      var nav = $('siteNav');
      var open = nav.classList.toggle('open');
      nt.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#siteNav a'), function (a) {
      a.addEventListener('click', function () { $('siteNav').classList.remove('open'); $('navToggle').setAttribute('aria-expanded', 'false'); });
    });

    // mode & mobile tabs
    $('modePay').addEventListener('click', function () { setMode('pay'); });
    $('modeWaiver').addEventListener('click', function () { setMode('waiver'); });
    $('tabEdit').addEventListener('click', function () { setMobileTab('edit'); });
    $('tabPreview').addEventListener('click', function () { setMobileTab('preview'); });

    // project & contractor inputs
    Object.keys(INPUT_MAP).forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', onProjectInput); el.addEventListener('change', onProjectInput); }
    });
    Object.keys(CON_MAP).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', onProjectInput);
    });

    // waiver inputs
    $('waiverState').addEventListener('change', onWaiverInput);
    $('waiverType').addEventListener('change', onWaiverInput);
    Object.keys(WAIVER_MAP).forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', onWaiverInput); el.addEventListener('change', onWaiverInput); }
    });

    // SOV list
    $('sovList').addEventListener('input', onSovInput);
    $('sovList').addEventListener('click', onSovClick);

    // CO list
    $('coList').addEventListener('input', onCoEvent);
    $('coList').addEventListener('change', onCoEvent);
    $('coList').addEventListener('click', onCoClick);

    // history
    $('historyList').addEventListener('click', onHistoryClick);

    // buttons
    $('addLineBtn').addEventListener('click', addLine);
    $('addCoBtn').addEventListener('click', addCo);
    $('rolloverBtn').addEventListener('click', doRollover);
    $('sampleBtn').addEventListener('click', function () {
      S = sampleState();
      resetWaiverFromProject();
      fullRender();
      toast('Sample project loaded.');
    });
    $('clearBtn').addEventListener('click', function () {
      if (!window.confirm('Clear all fields and start a blank project?')) return;
      S = blankState();
      resetWaiverFromProject();
      fullRender();
      toast('Blank project ready.');
    });
    $('downloadPdfBtn').addEventListener('click', downloadCurrentPdf);
    $('downloadBtnBottom').addEventListener('click', downloadCurrentPdf);
    $('downloadXlsxBtn').addEventListener('click', downloadXlsx);
    $('downloadCsvBtn').addEventListener('click', downloadCsv);
    $('waiverPdfBtn').addEventListener('click', downloadCurrentPdf);
    $('waiverSyncBtn').addEventListener('click', function () {
      resetWaiverFromProject();
      setFormFromState();
      refresh();
      toast('Waiver fields reset from the pay application.');
    });
    $('jsonExportBtn').addEventListener('click', exportJson);
    $('jsonImportBtn').addEventListener('click', function () { $('jsonInput').click(); });
    $('jsonInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { importJsonText(String(reader.result || '')); };
      reader.onerror = function () { toast('Could not read that file.', true); };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Pro: project library, company logo, waiver packet
    if ($('proSaveProjectBtn')) $('proSaveProjectBtn').addEventListener('click', saveLibraryEntry);
    if ($('proProjectList')) $('proProjectList').addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-lib-load],[data-lib-del]') : null;
      if (!t) return;
      if (t.getAttribute('data-lib-load')) loadLibraryEntry(t.getAttribute('data-lib-load'));
      else if (t.getAttribute('data-lib-del')) deleteLibraryEntry(t.getAttribute('data-lib-del'));
    });
    if ($('proLogoBtn')) $('proLogoBtn').addEventListener('click', function () {
      if (!isPro()) { toast('Company logo is a Pro feature. Activate a license to use it.', true); track('pro_gate_click', { feature: 'logo' }); if (window.PayAppPro) window.PayAppPro.openModal(); return; }
      $('proLogoInput').click();
    });
    if ($('proLogoInput')) $('proLogoInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      setProLogoFromFile(f);
      e.target.value = '';
    });
    if ($('proLogoClearBtn')) $('proLogoClearBtn').addEventListener('click', clearProLogo);
    if ($('proPacketBtn')) $('proPacketBtn').addEventListener('click', buildWaiverPacketZip);
  }

  function init() {
    populateStates();
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { raw = null; }
    if (raw && raw.app === 'PayAppOrbit' && raw.state) {
      S = normalizeState(raw.state);
    } else {
      S = sampleState();
      resetWaiverFromProject();
    }
    bindEvents();
    window.__toast = toast;
    if (window.PayAppPro) window.PayAppPro.onChange(applyProFeatures);
    setMode('pay');
    fullRender();
    applyProFeatures();
  }

  window.PayAppOrbit = {
    computeState: computeState,
    validateState: validateState,
    getState: function () { return S; },
    buildPayAppPdf: buildPayAppPdf,
    buildWaiverPdf: buildWaiverPdf,
    isPro: isPro
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
