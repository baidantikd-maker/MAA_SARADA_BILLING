import React, { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { BarChart3, Building2, FileText, LayoutDashboard, Plus, Settings, Trash2, Upload, Download, Printer, Search, X } from 'lucide-react'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { BillingData, Company, Entry } from './types'

const STORAGE_KEY = 'cbill'
const defaultData: BillingData = { companies: [], entries: [], bills: {}, seq: {}, prefix: 'INV' }

function loadData(): BillingData {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    return parsed ? { ...defaultData, ...parsed } : defaultData
  } catch {
    return defaultData
  }
}

const money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const monthLabel = (m: string) => m ? new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : ''
const uid = () => crypto.randomUUID()

export default function App() {
  const [data, setData] = useState<BillingData>(loadData)
  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(data)), [data])

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span>MS</span><small>Maa Sarada · billing</small></div>
        <nav className="nav">
          <NavLink to="/overview"><LayoutDashboard size={18}/>Overview</NavLink>
          <NavLink to="/entry"><Plus size={18}/>Bill entry</NavLink>
          <NavLink to="/bills"><FileText size={18}/>Bills &amp; invoices</NavLink>
          <NavLink to="/reports"><BarChart3 size={18}/>Reports</NavLink>
          <NavLink to="/companies"><Building2 size={18}/>Companies</NavLink>
          <NavLink to="/settings"><Settings size={18}/>Settings &amp; backup</NavLink>
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar"><span>Workspace&nbsp;&nbsp;/&nbsp;&nbsp;</span><b>{locationName(window.location.pathname)}</b><span className="saved">● Saved on this device</span></header>
        <main className="content">
          <Routes>
            <Route path="/" element={<Navigate to="/overview" replace/>}/>
            <Route path="/overview" element={<Overview data={data}/>}/>
            <Route path="/entry" element={<EntryPage data={data} setData={setData}/>}/>
            <Route path="/bills" element={<BillsPage data={data}/>}/>
            <Route path="/reports" element={<ReportsPage data={data}/>}/>
            <Route path="/companies" element={<CompaniesPage data={data} setData={setData}/>}/>
            <Route path="/settings" element={<SettingsPage data={data} setData={setData}/>}/>
          </Routes>
        </main>
      </div>
    </div>
  )
}

function locationName(path: string) {
  return ({ '/overview':'Overview','/entry':'Bill entry','/bills':'Bills & invoices','/reports':'Reports','/companies':'Companies','/settings':'Settings & backup' } as Record<string,string>)[path] || 'Overview'
}

function PageHead({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: React.ReactNode }) {
  return <><div className="eyebrow">{eyebrow}</div><div className="head"><h1>{title}</h1>{action}</div><p className="subtitle">{subtitle}</p></>
}

function Overview({ data }: { data: BillingData }) {
  const navigate = useNavigate()
  const month = new Date().toISOString().slice(0, 7)
  const monthEntries = data.entries.filter(e => e.month === month)
  const freight = monthEntries.reduce((sum, e) => sum + Number(e.amt || 0), 0)
  return <>
    <PageHead eyebrow="Maa Sarada International" title="Good day. Let's get billing done." subtitle="Your courier billing at a glance." action={<button className="btn primary" onClick={() => navigate('/entry')}><Plus size={16}/>New bill entry</button>}/>
    <div className="stats">
      <Stat label="Companies" value={String(data.companies.length)} detail="Credit accounts registered"/>
      <Stat label="This month's consignments" value={String(monthEntries.length)} detail={monthLabel(month)}/>
      <Stat label="Freight this month" value={money(freight)} detail="Before fuel and GST"/>
      <Stat label="Invoices issued" value={String(Object.keys(data.bills).length)} detail="All periods"/>
    </div>
    <section className="card"><div className="head"><h2>Recent billing activity</h2><button className="btn" onClick={() => navigate('/bills')}>View bills <span>→</span></button></div>
      {data.entries.length ? <div className="tablebox"><table><thead><tr><th>CN no.</th><th>Company</th><th>Billing month</th><th>Freight</th></tr></thead><tbody>{data.entries.slice(-8).reverse().map(e => <tr key={e.id}><td>{e.cn}</td><td>{data.companies.find(c => c.id === e.co)?.name || '—'}</td><td>{monthLabel(e.month)}</td><td>{money(e.amt)}</td></tr>)}</tbody></table></div> : <div className="empty">No activity yet. Add a consignment or register a company.</div>}
    </section>
  </>
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
}

function EntryPage({ data, setData }: { data: BillingData; setData: React.Dispatch<React.SetStateAction<BillingData>> }) {
  const [companyId, setCompanyId] = useState(data.companies[0]?.id || '')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [message, setMessage] = useState('')
  const [manualEntry, setManualEntry] = useState({ cn: '', date: '', pieces: '1', weight: '', distance: '', amount: '', cargoType: '' })
  const [activeBillId, setActiveBillId] = useState('1')
  const company = data.companies.find(c => c.id === companyId)
  const rows = data.entries.filter(e => e.co === companyId && e.month === month && (e.billId || '1') === activeBillId)
  const totals = useMemo(() => calculateTotals(rows, company), [rows, company])
  const invoiceKey = `${companyId}|${month}|${activeBillId}`
  const legacyInvoiceKey = `${companyId}|${month}`

  useEffect(() => setActiveBillId('1'), [companyId, month])

  function ensureInvoiceInData(old: BillingData): BillingData {
    if (!companyId) return old
    if (activeBillId === '1' && old.bills[legacyInvoiceKey]) return old
    if (old.bills[invoiceKey]) return old
    const sequence = (old.seq[month] || 0) + 1
    const invoice = `${old.prefix}/${month.slice(2).replace('-', '')}/${String(sequence).padStart(3, '0')}`
    const nextBills = { ...old.bills, [invoiceKey]: invoice }
    if (activeBillId === '1') nextBills[legacyInvoiceKey] = invoice
    return { ...old, seq: { ...old.seq, [month]: sequence }, bills: nextBills }
  }

  const billIds = Array.from(new Set([
    '1',
    ...data.entries.filter(e => e.co === companyId && e.month === month).map(e => e.billId || '1'),
    ...Object.keys(data.bills).filter(key => key.startsWith(`${companyId}|${month}|`)).map(key => key.split('|')[2]),
  ])).sort((a, b) => Number(a) - Number(b))

  function generateNewBill() {
    if (!companyId) return
    const nextId = String(Math.max(...billIds.map(Number)) + 1)
    setData(old => {
      const oldInvoiceKey = `${companyId}|${month}|${nextId}`
      if (old.bills[oldInvoiceKey]) return old
      const sequence = (old.seq[month] || 0) + 1
      const invoice = `${old.prefix}/${month.slice(2).replace('-', '')}/${String(sequence).padStart(3, '0')}`
      return { ...old, seq: { ...old.seq, [month]: sequence }, bills: { ...old.bills, [oldInvoiceKey]: invoice } }
    })
    setActiveBillId(nextId)
    setMessage(`Bill ${nextId} generated. Entries added now will belong to this bill.`)
  }

  function addEntry(event: React.FormEvent) {
    event.preventDefault()
    if (!companyId) {
      setMessage('Select a company before saving.')
      return
    }
    const cn = manualEntry.cn.trim()
    const amount = Number(manualEntry.amount)
    if (!cn) {
      setMessage('CN number is required.')
      return
    }
    if (!amount || amount < 0) {
      setMessage('Enter a valid amount.')
      return
    }
    const duplicate = data.entries.some(e => e.cn.trim().toLowerCase() === cn.toLowerCase())
    if (duplicate && !confirm('This CN number already exists. Save it anyway?')) return

    const newEntry: Entry = {
      id: uid(), co: companyId, month, billId: activeBillId,
      cn,
      date: manualEntry.date,
      loc: '',
      distance: Number(manualEntry.distance) || 0,
      pcs: Number(manualEntry.pieces) || 1,
      wt: Number(manualEntry.weight) || 0,
      type: manualEntry.cargoType,
      amt: amount,
      pod: false,
    }
    setData(old => {
      const withInvoice = ensureInvoiceInData(old)
      return { ...withInvoice, entries: [newEntry, ...old.entries] }
    })
    setManualEntry({ cn: '', date: '', pieces: '1', weight: '', distance: '', amount: '', cargoType: '' })
    setMessage('Consignment saved.')
  }

  function updateEntry(id: string, key: keyof Entry, value: string | number | boolean) {
    setData(old => ({ ...old, entries: old.entries.map(e => e.id === id ? { ...e, [key]: typeof value === 'string' && ['amt','wt','distance','pcs'].includes(key) ? Number(value) || 0 : value } : e) }))
  }

  async function importFile(file?: File) {
    if (!file || !companyId) return
    setMessage(file && !companyId ? 'Select a company first.' : '')
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
    let added = 0
    let skipped = 0
    setData(old => {
      const known = new Set(old.entries.map(e => e.cn.trim().toLowerCase()).filter(Boolean))
      const additions: Entry[] = []
      for (const record of records) {
        const row = Object.entries(record).reduce<Record<string, unknown>>((out, [key, value]) => { out[key.toLowerCase()] = value; return out }, {})
        const cn = String(findValue(row, ['cn','awb','docket','consign']) || '').trim()
        const amt = Number(String(findValue(row, ['rate','amount','freight']) ?? '').replace(/,/g, ''))
        if (!cn || !amt) { skipped++; continue }
        if (known.has(cn.toLowerCase())) { skipped++; continue }
        known.add(cn.toLowerCase())
        const dateValue = findValue(row, ['date'])
        additions.push({ id: uid(), co: companyId, month, billId: activeBillId, cn, date: parseDate(dateValue), loc: String(findValue(row,['location','destination','city','place']) || ''), distance: 0, pcs: Number(findValue(row,['piece','pieces','pcs']) || 1), wt: Number(findValue(row,['weight','wt']) || 0), type: String(findValue(row,['type','cargo']) || ''), amt, pod: false })
        added++
      }
      if (!additions.length) return old
      const withEntries = { ...old, entries: [...additions, ...old.entries] }
      return ensureInvoiceInData(withEntries)
    })
    setMessage(`Added ${added}, skipped ${skipped}`)
  }

  return <>
    <PageHead eyebrow="Billing desk" title="Bill entry" subtitle="Add consignments manually or import a spreadsheet."/>
    <section className="card"><div className="row">
      <Field label="Company"><select value={companyId} onChange={e => setCompanyId(e.target.value)}><option value="">Select company</option>{data.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Billing month"><input type="month" value={month} onChange={e => setMonth(e.target.value)}/></Field>
      <Field label="Bill"><select value={activeBillId} onChange={e => setActiveBillId(e.target.value)}>{billIds.map(id => <option key={id} value={id}>Bill {id}</option>)}</select></Field>
      <button type="button" className="btn" onClick={generateNewBill} disabled={!companyId}>＋ Generate another bill</button>
      <span className="tag">{activeBillId === '1' ? (data.bills[legacyInvoiceKey] || data.bills[invoiceKey] || 'Invoice on first save') : (data.bills[invoiceKey] || 'Invoice on first save')}</span>
    </div></section>
    <section className="card">
      <div className="head"><h2>New manual entry</h2></div>
      <form className="manual-entry-grid" onSubmit={addEntry}>
        <Field label="CN number *"><input required placeholder="Enter CN number" value={manualEntry.cn} onChange={e => setManualEntry({...manualEntry, cn:e.target.value})}/></Field>
        <Field label="Date"><input type="date" value={manualEntry.date} onChange={e => setManualEntry({...manualEntry, date:e.target.value})}/></Field>
        <Field label="No. of pieces"><input type="number" min="1" step="1" value={manualEntry.pieces} onChange={e => setManualEntry({...manualEntry, pieces:e.target.value})}/></Field>
        <Field label="Weight (kg)"><input type="number" min="0" step="0.01" placeholder="0.00" value={manualEntry.weight} onChange={e => setManualEntry({...manualEntry, weight:e.target.value})}/></Field>
        <Field label="Distance (km)"><input type="number" min="0" step="0.01" placeholder="0.00" value={manualEntry.distance} onChange={e => setManualEntry({...manualEntry, distance:e.target.value})}/></Field>
        <Field label="Select company"><select value={companyId} onChange={e => setCompanyId(e.target.value)}><option value="">Select company</option>{data.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Amount *"><input required type="number" min="0" step="0.01" placeholder="0.00" value={manualEntry.amount} onChange={e => setManualEntry({...manualEntry, amount:e.target.value})}/></Field>
        <Field label="Cargo type"><input placeholder="Document / Parcel" value={manualEntry.cargoType} onChange={e => setManualEntry({...manualEntry, cargoType:e.target.value})}/></Field>
        <Field label="Invoice number"><input readOnly value={activeBillId === '1' ? (data.bills[legacyInvoiceKey] || data.bills[invoiceKey] || 'Generated on save') : (data.bills[invoiceKey] || 'Generated on save')} className="readonly-field"/></Field>
        <div className="manual-actions"><button type="submit" className="btn primary" disabled={!companyId}><Plus size={16}/>Save entry</button></div>
      </form>
      {message && <p className="import-message">{message}</p>}
    </section>
    <section className="card"><div className="head"><div><h2>Import consignments</h2><p className="subtitle compact">Excel or CSV · columns matched by header · duplicates skipped</p></div><label className="btn"><Upload size={16}/>Choose file<input type="file" accept=".xlsx,.xls,.csv" className="hide" onChange={e => void importFile(e.target.files?.[0])}/></label></div>{message && <p className="import-message">{message}</p>}</section>
    <section className="card"><div className="head"><h2>Consignments · {rows.length}</h2></div><p className="subtitle compact">Click a value to edit inline</p>
      {rows.length ? <div className="tablebox entry-table"><table><thead><tr><th>CN</th><th>Date</th><th>Distance km</th><th>Pieces</th><th>Weight kg</th><th>Type</th><th>Freight</th><th>POD</th><th></th></tr></thead><tbody>{rows.map(e => <tr key={e.id}>{(['cn','date','distance','pcs','wt','type','amt'] as (keyof Entry)[]).map(key => <td key={key}><input type={key==='date'?'date':(['pcs','wt','distance','amt'].includes(key)?'number':'text')} step="0.01" value={String(e[key] ?? '')} onChange={event => updateEntry(e.id,key,event.target.value)}/></td>)}<td><input type="checkbox" checked={e.pod} onChange={event => updateEntry(e.id,'pod',event.target.checked)}/></td><td><button className="icon-danger" title="Delete consignment" onClick={() => setData(old => ({ ...old, entries: old.entries.filter(x => x.id !== e.id) }))}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div> : <div className="empty">No consignments for this company and month.</div>}
      {rows.length > 0 && <div className="totals"><Summary label="Freight" value={totals.freight}/><Summary label="Fuel surcharge" value={totals.fuel}/><Summary label={company?.ig ? 'IGST' : 'CGST'} value={company?.ig ? totals.gst : totals.gst/2}/>{!company?.ig && <Summary label="SGST" value={totals.gst/2}/>}<Summary label="Grand total" value={totals.total} strong/></div>}
    </section>
  </>
}

function findValue(row: Record<string, unknown>, names: string[]) {
  for (const [key, value] of Object.entries(row)) if (names.some(name => key.includes(name))) return value
  return ''
}

function parseDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0,10)
  const text = String(value || '').trim()
  const match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  return match ? `${match[3]}-${match[2].padStart(2,'0')}-${match[1].padStart(2,'0')}` : /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : ''
}

function calculateTotals(rows: Entry[], company?: Company) {
  const freight = rows.reduce((sum, e) => sum + Number(e.amt || 0), 0)
  const fuel = freight * (company?.fuel || 0) / 100
  const gst = (freight + fuel) * (company?.tax ?? 18) / 100
  return { freight, fuel, gst, total: freight + fuel + gst }
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="field"><label>{label}</label>{children}</div> }
function Summary({ label, value, strong=false }: { label: string; value: number; strong?: boolean }) { return <div className={strong?'summary-row total-row':'summary-row'}><span>{label}</span><b>{money(value)}</b></div> }

function BillsPage({ data }: { data: BillingData }) {
  const [companyId, setCompanyId] = useState(data.companies[0]?.id || '')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [activeBillId, setActiveBillId] = useState('1')
  const [search, setSearch] = useState('')
  const company = data.companies.find(c => c.id === companyId)
  const rows = data.entries.filter(e => e.co === companyId && e.month === month && (e.billId || '1') === activeBillId)
  const totals = calculateTotals(rows, company)
  const invoiceKey = `${companyId}|${month}|${activeBillId}`
  const legacyInvoiceKey = `${companyId}|${month}`
  const invoice = activeBillId === '1'
    ? (data.bills[legacyInvoiceKey] || data.bills[invoiceKey] || 'Not issued')
    : (data.bills[invoiceKey] || 'Not issued')
  const billIds = Array.from(new Set([
    '1',
    ...data.entries.filter(e => e.co === companyId && e.month === month).map(e => e.billId || '1'),
    ...Object.keys(data.bills).filter(key => key.startsWith(`${companyId}|${month}|`)).map(key => key.split('|')[2]),
  ])).sort((a, b) => Number(a) - Number(b))

  function downloadXlsx() {
    const sheet = XLSX.utils.json_to_sheet(rows.map((e,i) => ({ '#':i+1, 'CN no.':e.cn, 'Booking date':e.date, Destination:e.loc, Pieces:e.pcs, Weight:e.wt, Type:e.type, Freight:e.amt })))
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, sheet, 'Bill')
    XLSX.writeFile(workbook, `${invoice.replaceAll('/','-')}.xlsx`)
  }

  const visible = data.entries.filter(e => !search || e.cn.toLowerCase().includes(search.toLowerCase()) || data.companies.find(c => c.id === e.co)?.name.toLowerCase().includes(search.toLowerCase()))
  return <>
    <PageHead eyebrow="Invoice desk" title="Bills &amp; invoices" subtitle="Review totals and export or print a monthly bill."/>
    <section className="card"><div className="row"><Field label="Company"><select value={companyId} onChange={e => { setCompanyId(e.target.value); setActiveBillId('1') }}><option value="">Select company</option>{data.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Billing month"><input type="month" value={month} onChange={e => { setMonth(e.target.value); setActiveBillId('1') }}/></Field><Field label="Bill"><select value={activeBillId} onChange={e => setActiveBillId(e.target.value)}>{billIds.map(id => <option key={id} value={id}>Bill {id}</option>)}</select></Field><div className="actions"><button className="btn" onClick={() => window.print()}><Printer size={16}/>Print / PDF</button><button className="btn primary" onClick={downloadXlsx} disabled={!rows.length}><Download size={16}/>Download xlsx</button></div></div></section>
    {company && rows.length ? <article className="bill"><div className="bill-head"><div><h2>Maa Sarada International</h2><p>Desk to Desk Courier and Cargo Limited</p><p>Courier freight statement</p></div><div className="bill-right"><b>{invoice}</b><span>Billing period: {monthLabel(month)}</span><span>Invoice date: {new Date().toLocaleDateString('en-IN')}</span></div></div><div className="bill-to"><b>Bill to: {company.name}</b><br/>{company.addr || ''}<br/>GSTIN: {company.gst || '—'}</div><div className="tablebox"><table><thead><tr><th>#</th><th>CN no.</th><th>Booking date</th><th>Destination</th><th>Pieces</th><th>Weight</th><th>Type</th><th>Freight</th></tr></thead><tbody>{rows.map((e,i)=><tr key={e.id}><td>{i+1}</td><td>{e.cn}</td><td>{e.date}</td><td>{e.loc}</td><td>{e.pcs}</td><td>{e.wt}</td><td>{e.type}</td><td className="right">{e.amt.toFixed(2)}</td></tr>)}</tbody></table></div><div className="totals bill-totals"><Summary label="Freight" value={totals.freight}/><Summary label="Fuel surcharge" value={totals.fuel}/><Summary label={company.ig?'IGST':'CGST'} value={company.ig?totals.gst:totals.gst/2}/>{!company.ig&&<Summary label="SGST" value={totals.gst/2}/>}<Summary label="Grand total" value={totals.total} strong/></div></article> : <section className="card"><div className="empty">Select a company and month with consignments to preview the bill.</div></section>}
  </>
}

function CompaniesPage({ data, setData }: { data: BillingData; setData: React.Dispatch<React.SetStateAction<BillingData>> }) {
  const [editing, setEditing] = useState<Company | null>(null)
  const [showModal, setShowModal] = useState(false)
  function open(company?: Company) { setEditing(company ? { ...company } : { id:'',code:'',name:'',addr:'',gst:'',phone:'',fuel:0,tax:18,ig:false }); setShowModal(true) }
  function save(event: React.FormEvent) {
    event.preventDefault(); if (!editing) return
    const company = { ...editing, name:editing.name.trim(), id:editing.id || uid() }
    setData(old => ({ ...old, companies: editing.id ? old.companies.map(c => c.id === company.id ? company : c) : [...old.companies, company] }))
    setShowModal(false)
  }
  function remove(company: Company) {
    if (!confirm(`Delete ${company.name} and all its bill entries?`)) return
    setData(old => ({ ...old, companies:old.companies.filter(c=>c.id!==company.id), entries:old.entries.filter(e=>e.co!==company.id), bills:Object.fromEntries(Object.entries(old.bills).filter(([key])=>!key.startsWith(company.id+'|'))) }))
  }
  return <><PageHead eyebrow="Party master" title="Companies" subtitle="Register and maintain credit company accounts." action={<button className="btn primary" onClick={()=>open()}><Plus size={16}/>Register company</button>}/><section className="card">{data.companies.length?<div className="company-grid">{data.companies.map(c=><article className="company-card" key={c.id}><div className="company-top"><div className="company-mark">{c.name.slice(0,1).toUpperCase()}</div><div><h3>{c.name}</h3><span>{c.code || 'No customer code'}</span></div></div><p>{c.addr || 'No address'}<br/>GSTIN: {c.gst || '—'}<br/>Phone: {c.phone || '—'}</p><div className="company-actions"><button className="btn" onClick={()=>open(c)}>Edit</button><button className="icon-danger" title="Delete company" onClick={()=>remove(c)}><Trash2 size={16}/></button></div></article>)}</div>:<div className="empty">No companies registered yet.</div>}</section>{showModal&&editing&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowModal(false)}}><form className="modal" onSubmit={save}><div className="modal-head"><h2>{editing.id?'Edit company':'Register company'}</h2><button type="button" className="icon-btn" onClick={()=>setShowModal(false)}><X size={18}/></button></div><p className="subtitle compact">Company details appear on the bill.</p><div className="form-grid"><Field label="Customer code"><input value={editing.code} onChange={e=>setEditing({...editing,code:e.target.value})}/></Field><Field label="Company name *"><input required value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})}/></Field><Field label="Address"><input value={editing.addr} onChange={e=>setEditing({...editing,addr:e.target.value})}/></Field><Field label="GST number"><input value={editing.gst} onChange={e=>setEditing({...editing,gst:e.target.value})}/></Field><Field label="Phone"><input value={editing.phone} onChange={e=>setEditing({...editing,phone:e.target.value})}/></Field><Field label="Fuel surcharge %"><input type="number" step="0.01" value={editing.fuel} onChange={e=>setEditing({...editing,fuel:Number(e.target.value)})}/></Field><Field label="GST %"><input type="number" step="0.01" value={editing.tax} onChange={e=>setEditing({...editing,tax:Number(e.target.value)})}/></Field><Field label="Tax type"><select value={editing.ig?'true':'false'} onChange={e=>setEditing({...editing,ig:e.target.value==='true'})}><option value="false">CGST + SGST</option><option value="true">IGST</option></select></Field></div><div className="modal-actions"><button type="button" className="btn" onClick={()=>setShowModal(false)}>Cancel</button><button className="btn primary">Save company</button></div></form></div>}</>
}

function ReportsPage({ data }: { data: BillingData }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [companyId, setCompanyId] = useState('')

  const monthEntries = data.entries.filter(e => e.month === month && (!companyId || e.co === companyId))
  const companyIds = Array.from(new Set(monthEntries.map(e => e.co)))
  const rows = companyIds.map(id => {
    const company = data.companies.find(c => c.id === id)
    const entries = monthEntries.filter(e => e.co === id)
    const totals = calculateTotals(entries, company)
    return { company, entries: entries.length, ...totals }
  })

  const grand = rows.reduce((sum, row) => ({
    entries: sum.entries + row.entries,
    freight: sum.freight + row.freight,
    fuel: sum.fuel + row.fuel,
    gst: sum.gst + row.gst,
    total: sum.total + row.total,
  }), { entries: 0, freight: 0, fuel: 0, gst: 0, total: 0 })

  function downloadPdfReport() {
    if (!rows.length) return
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(16)
    pdf.text('Maa Sarada International', 14, 16)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(11)
    pdf.text(`${monthLabel(month)} Monthly Billing Report`, 14, 24)
    pdf.text(companyId ? `Company: ${data.companies.find(c => c.id === companyId)?.name || ''}` : 'Company: All companies', 14, 30)

    autoTable(pdf, {
      startY: 36,
      head: [['Company', 'Consignments', 'Base Amount', 'Fuel', 'GST', 'Total']],
      body: rows.map(row => [
        row.company?.name || 'Unknown company',
        String(row.entries),
        money(row.freight),
        money(row.fuel),
        money(row.gst),
        money(row.total),
      ]),
      foot: [['GRAND TOTAL', String(grand.entries), money(grand.freight), money(grand.fuel), money(grand.gst), money(grand.total)]],
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [23, 107, 80] },
      footStyles: { fillColor: [238, 244, 239], textColor: [28, 41, 35], fontStyle: 'bold' },
      margin: { left: 14, right: 14 },
    })

    pdf.save(`monthly-report-${month}.pdf`)
  }

  function downloadReport() {
    const sheet = XLSX.utils.json_to_sheet([
      ...rows.map(row => ({
        Company: row.company?.name || 'Unknown company',
        Consignments: row.entries,
        'Base amount': row.freight,
        'Fuel surcharge': row.fuel,
        GST: row.gst,
        'Grand total': row.total,
      })),
      { Company:'GRAND TOTAL', Consignments:grand.entries, 'Base amount':grand.freight, 'Fuel surcharge':grand.fuel, GST:grand.gst, 'Grand total':grand.total },
    ])
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, sheet, 'Monthly Report')
    XLSX.writeFile(workbook, `monthly-report-${month}.xlsx`)
  }

  return <>
    <PageHead eyebrow="Monthly summary" title="Reports" subtitle="View company-wise billing totals for a selected month." action={<div className="actions"><button className="btn" onClick={() => window.print()}><Printer size={16}/>Print</button><button className="btn" onClick={downloadPdfReport} disabled={!rows.length}><Download size={16}/>Download PDF</button><button className="btn primary" onClick={downloadReport} disabled={!rows.length}><Download size={16}/>Download XLSX</button></div>}/>
    <section className="card"><div className="row">
      <Field label="Billing month"><input type="month" value={month} onChange={e => setMonth(e.target.value)}/></Field>
      <Field label="Company"><select value={companyId} onChange={e => setCompanyId(e.target.value)}><option value="">All companies</option>{data.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    </div></section>
    <section className="card">
      <div className="head"><h2>{monthLabel(month)} report</h2><span className="tag">{rows.length} companies · {grand.entries} consignments</span></div>
      {rows.length ? <div className="tablebox report-table"><table><thead><tr><th>Company</th><th>Consignments</th><th>Base amount</th><th>Fuel</th><th>GST</th><th>Total</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.company?.id || 'unknown'}><td>{row.company?.name || 'Unknown company'}</td><td>{row.entries}</td><td>{money(row.freight)}</td><td>{money(row.fuel)}</td><td>{money(row.gst)}</td><td className="report-total">{money(row.total)}</td></tr>)}
        <tr className="grand-total-row"><td>GRAND TOTAL</td><td>{grand.entries}</td><td>{money(grand.freight)}</td><td>{money(grand.fuel)}</td><td>{money(grand.gst)}</td><td>{money(grand.total)}</td></tr>
      </tbody></table></div> : <div className="empty">No billing entries found for this month.</div>}
    </section>
  </>
}

function SettingsPage({ data, setData }: { data: BillingData; setData: React.Dispatch<React.SetStateAction<BillingData>> }) {
  const restoreRef = useRef<HTMLInputElement>(null)
  function backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    const link = document.createElement('a'); link.href=url; link.download='maa-sarada-courier-backup.json'; link.click(); URL.revokeObjectURL(url)
  }
  function restore(file?: File) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => { try { const restored = JSON.parse(String(reader.result)); if (!Array.isArray(restored.companies)||!Array.isArray(restored.entries)||!confirm('Replace current billing data with this backup?')) return; setData(restored) } catch { alert('Invalid backup.') } }
    reader.readAsText(file)
  }
  return <><PageHead eyebrow="Workspace" title="Settings &amp; backup" subtitle="Manage invoice numbering and protect your local data."/><section className="card"><h2>Invoice settings</h2><div className="row settings-row"><Field label="Invoice prefix"><input value={data.prefix} onChange={e=>setData(old=>({...old,prefix:e.target.value.trim().toUpperCase()||'INV'}))}/></Field><span className="setting-preview">Format: {data.prefix}/YYMM/NNN</span></div></section><section className="card"><h2>Data backup</h2><p className="subtitle">Your data is stored in this browser. Download a backup regularly.</p><div className="actions"><button className="btn" onClick={backup}><Download size={16}/>Download backup</button><button className="btn" onClick={()=>restoreRef.current?.click()}><Upload size={16}/>Restore backup</button><input ref={restoreRef} type="file" accept=".json" className="hide" onChange={e=>restore(e.target.files?.[0])}/></div></section></>
}
