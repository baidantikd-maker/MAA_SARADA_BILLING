import React, { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { BarChart3, Banknote, Building2, FileText, LayoutDashboard, Plus, Settings, Trash2, Upload, Download, Printer, Search, X, Pencil, Mail } from 'lucide-react'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from './supabase'
import type { BillingData, CashCustomer, Company, Entry } from './types'

const STORAGE_KEY = 'cbill'
const defaultData: BillingData = { companies: [], cashCustomers: [], entries: [], bills: {}, billDates: {}, seq: {}, cashSeq: {}, prefix: 'MAA' }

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

function billingCustomer(data: BillingData, id: string): Company | undefined {
  const company = data.companies.find(item => item.id === id)
  if (company) return company
  const customer = data.cashCustomers?.find(item => item.id === id)
  return customer ? { ...customer, code: '', phone: '', fuel: 0, tax: 18, ig: false } : undefined
}

export default function App() {
  const client = supabase
  if (!isSupabaseConfigured || !client) return <SupabaseConfiguration />
  return <BillingWorkspace client={client}/>
}

function SupabaseConfiguration() {
  return <div className="auth-screen"><div className="auth-card">
    <div className="brand-mark">MS</div><div className="eyebrow">One-time setup</div><h1>Connect Supabase</h1>
    <p>Add your Supabase project URL and public key to <code>.env.local</code>, run the SQL in <code>supabase/schema.sql</code>, then restart the app.</p>
    <a className="btn primary" href="/SUPABASE_SETUP.md" target="_blank" rel="noreferrer">Open setup instructions</a>
  </div></div>
}

function BillingWorkspace({ client }: { client: SupabaseClient }) {
  const [data, setData] = useState<BillingData>(defaultData)
  const [workspaceReady, setWorkspaceReady] = useState(false)
  const [workspaceError, setWorkspaceError] = useState('')
  const [syncStatus, setSyncStatus] = useState('Loading cloud data…')

  useEffect(() => {
    let active = true
    async function loadCloudData() {
      setSyncStatus('Loading cloud data…')
      const { data: record, error } = await client.from('billing_workspace').select('data').eq('id', 'main').maybeSingle()
      if (!active) return
      if (error) { setWorkspaceError(error.message); setSyncStatus('Cloud connection failed'); return }
      if (record?.data) {
        setData({ ...defaultData, ...record.data, prefix: 'MAA' } as BillingData)
        setWorkspaceReady(true)
        setSyncStatus('Connected to Supabase')
        return
      }
      const localData = localStorage.getItem(STORAGE_KEY) ? loadData() : defaultData
      setData({ ...localData, prefix: 'MAA' })
      setWorkspaceReady(true)
      setSyncStatus('Preparing Supabase workspace…')
    }
    void loadCloudData()
    return () => { active = false }
  }, [client])

  useEffect(() => {
    if (!workspaceReady) return
    const timer = window.setTimeout(async () => {
      setSyncStatus('Saving to Supabase…')
      const { error } = await client.from('billing_workspace').upsert({ id: 'main', data, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      if (error) { setSyncStatus('Cloud save failed'); setWorkspaceError(error.message); return }
      setWorkspaceError('')
      setSyncStatus('Saved to Supabase')
    }, 500)
    return () => window.clearTimeout(timer)
  }, [client, data, workspaceReady])

  if (workspaceError && !workspaceReady) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">MS</div><h1>Could not load cloud data</h1><p className="auth-error">{workspaceError}</p><p>Check that <code>supabase/schema.sql</code> has been run and the project keys in <code>.env.local</code> are correct.</p><button className="btn primary" onClick={() => window.location.reload()}>Try again</button></div></div>
  if (!workspaceReady) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">MS</div><h1>Loading bills</h1><p>Connecting to your Supabase database…</p></div></div>

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span>MS</span><small>Maa Sarada · billing</small></div>
        <nav className="nav">
          <NavLink to="/overview"><LayoutDashboard size={18}/>Overview</NavLink>
          <NavLink to="/entry"><Plus size={18}/>Bill entry</NavLink>
          <NavLink to="/cash-entry"><Banknote size={18}/>Cash bill entry</NavLink>
          <NavLink to="/bills"><FileText size={18}/>Bills &amp; invoices</NavLink>
          <NavLink to="/reports"><BarChart3 size={18}/>Reports</NavLink>
          <NavLink to="/companies"><Building2 size={18}/>Companies</NavLink>
          <NavLink to="/settings"><Settings size={18}/>Settings &amp; backup</NavLink>
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar"><span>Workspace&nbsp;&nbsp;/&nbsp;&nbsp;</span><b>{locationName(window.location.pathname)}</b><span className="saved">● {syncStatus}</span></header>
        {workspaceError && <div className="cloud-error">Could not save the latest change to Supabase: {workspaceError}</div>}
        <main className="content">
          <Routes>
            <Route path="/" element={<Navigate to="/overview" replace/>}/>
            <Route path="/overview" element={<Overview data={data}/>}/>
            <Route path="/entry" element={<EntryPage data={data} setData={setData}/>}/>
            <Route path="/cash-entry" element={<EntryPage data={data} setData={setData} mode="cash"/>}/>
            <Route path="/bills" element={<BillsPage data={data} setData={setData}/>}/>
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
  return ({ '/overview':'Overview','/entry':'Bill entry','/cash-entry':'Cash bill entry','/bills':'Bills & invoices','/reports':'Reports','/companies':'Companies','/settings':'Settings & backup' } as Record<string,string>)[path] || 'Overview'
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
      {data.entries.length ? <div className="tablebox"><table><thead><tr><th>CN no.</th><th>Customer</th><th>Billing month</th><th>Freight</th></tr></thead><tbody>{data.entries.slice(-8).reverse().map(e => <tr key={e.id}><td>{e.cn}</td><td>{billingCustomer(data, e.co)?.name || '—'}</td><td>{monthLabel(e.month)}</td><td>{money(e.amt)}</td></tr>)}</tbody></table></div> : <div className="empty">No activity yet. Add a consignment or register a company.</div>}
    </section>
  </>
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
}

type BillType = 'credit' | 'cash'

function billInvoiceKey(companyId: string, month: string, billId: string, billType: BillType) {
  return billType === 'cash' ? `${companyId}|${month}|cash|${billId}` : `${companyId}|${month}|${billId}`
}

function nextCashSequence(data: BillingData, year: string) {
  const pattern = new RegExp(`^CASH/(\\d+)/${year}$`, 'i')
  const recordedMax = Object.values(data.bills).reduce((max, invoice) => Math.max(max, Number(invoice.match(pattern)?.[1] || 0)), 0)
  return Math.max(data.cashSeq?.[year] || 0, recordedMax) + 1
}

function nextCreditSequence(data: BillingData, year: string) {
  const pattern = new RegExp(`^MAA/(\\d+)/${year}$`, 'i')
  const recordedMax = Object.values(data.bills).reduce((max, invoice) => Math.max(max, Number(invoice.match(pattern)?.[1] || 0)), 0)
  return Math.max(data.seq[year] || 0, 174, recordedMax) + 1
}

function EntryPage({ data, setData, mode = 'credit' }: { data: BillingData; setData: React.Dispatch<React.SetStateAction<BillingData>>; mode?: BillType }) {
  const [companyId, setCompanyId] = useState(data.companies[0]?.id || (mode === 'cash' ? data.cashCustomers?.[0]?.id : '') || '')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [message, setMessage] = useState('')
  const [manualEntry, setManualEntry] = useState({ cn: '', date: '', pieces: '1', weight: '', location: '', amount: '', cargoType: '' })
  const [activeBillId, setActiveBillId] = useState('1')
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null)
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set())
  const [deleteBillOpen, setDeleteBillOpen] = useState(false)
  const [billNumberConfirmation, setBillNumberConfirmation] = useState('')
  const [invoiceNumberOpen, setInvoiceNumberOpen] = useState(false)
  const [invoiceNumberInput, setInvoiceNumberInput] = useState('')
  const [cashCustomerOpen, setCashCustomerOpen] = useState(false)
  const [cashCustomerDraft, setCashCustomerDraft] = useState<CashCustomer>({ id: '', name: '', addr: '', gst: '' })
  const isCash = mode === 'cash'
  const company = isCash ? billingCustomer(data, companyId) : data.companies.find(c => c.id === companyId)
  const customers = isCash ? [...data.companies, ...(data.cashCustomers || [])] : data.companies
  const rows = data.entries
    .filter(e => e.co === companyId && e.month === month && (e.billType || 'credit') === mode && (e.billId || '1') === activeBillId)
    .sort((a, b) => a.date.localeCompare(b.date))
  const totals = useMemo(() => calculateTotals(rows, company), [rows, company])
  const invoiceKey = billInvoiceKey(companyId, month, activeBillId, mode)
  const legacyInvoiceKey = `${companyId}|${month}`
  const activeInvoice = !isCash && activeBillId === '1'
    ? (data.bills[legacyInvoiceKey] || data.bills[invoiceKey] || (rows.length ? `Bill ${activeBillId}` : ''))
    : (data.bills[invoiceKey] || (rows.length ? `${isCash ? 'Cash bill' : 'Bill'} ${activeBillId}` : ''))
  const selectedCount = rows.filter(entry => selectedEntryIds.has(entry.id)).length

  useEffect(() => {
    setActiveBillId('1')
    setSelectedEntryIds(new Set())
  }, [companyId, month])

  useEffect(() => setSelectedEntryIds(new Set()), [activeBillId])

  function ensureInvoiceInData(old: BillingData): BillingData {
    if (!companyId) return old
    if (!isCash && activeBillId === '1' && old.bills[legacyInvoiceKey]) return old
    if (old.bills[invoiceKey]) return old
    const year = month.slice(0, 4)
    if (isCash) {
      const sequence = nextCashSequence(old, year)
      const invoice = `CASH/${sequence}/${year}`
      return { ...old, cashSeq: { ...(old.cashSeq || {}), [year]: sequence }, bills: { ...old.bills, [invoiceKey]: invoice } }
    }
    const sequence = nextCreditSequence(old, year)
    const invoice = `MAA/${sequence}/${year}`
    const nextBills = { ...old.bills, [invoiceKey]: invoice }
    if (activeBillId === '1') nextBills[legacyInvoiceKey] = invoice
    return { ...old, prefix: 'MAA', seq: { ...old.seq, [year]: sequence }, bills: nextBills }
  }

  const billIds = Array.from(new Set([
    '1',
    ...data.entries.filter(e => e.co === companyId && e.month === month && (e.billType || 'credit') === mode).map(e => e.billId || '1'),
    ...Object.keys(data.bills).filter(key => isCash ? key.startsWith(`${companyId}|${month}|cash|`) : key.startsWith(`${companyId}|${month}|`) && key.split('|').length === 3).map(key => key.split('|')[isCash ? 3 : 2]),
  ])).sort((a, b) => Number(a) - Number(b))

  function generateNewBill() {
    if (!companyId) return
    const nextId = String(Math.max(...billIds.map(Number)) + 1)
    setData(old => {
      const oldInvoiceKey = billInvoiceKey(companyId, month, nextId, mode)
      if (old.bills[oldInvoiceKey]) return old
      const year = month.slice(0, 4)
      if (isCash) {
        const sequence = nextCashSequence(old, year)
        const invoice = `CASH/${sequence}/${year}`
        return { ...old, cashSeq: { ...(old.cashSeq || {}), [year]: sequence }, bills: { ...old.bills, [oldInvoiceKey]: invoice } }
      }
      const sequence = nextCreditSequence(old, year)
      const invoice = `MAA/${sequence}/${year}`
      return { ...old, prefix: 'MAA', seq: { ...old.seq, [year]: sequence }, bills: { ...old.bills, [oldInvoiceKey]: invoice } }
    })
    setActiveBillId(nextId)
    setMessage(`${isCash ? 'Cash bill' : 'Bill'} ${nextId} generated. Entries added now will belong to this bill.`)
  }

  function addCashCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = cashCustomerDraft.name.trim()
    if (!name) return
    const registered = data.companies.find(company => company.name.trim().toLowerCase() === name.toLowerCase())
    if (registered) {
      setCompanyId(registered.id)
      setCashCustomerOpen(false)
      setMessage(`${name} is already in the registered customer list.`)
      return
    }
    const existing = (data.cashCustomers || []).find(customer => customer.name.trim().toLowerCase() === name.toLowerCase())
    if (existing) {
      setCompanyId(existing.id)
      setCashCustomerOpen(false)
      setMessage(`${name} is already in the cash customer list.`)
      return
    }
    const customer = { ...cashCustomerDraft, id: uid(), name }
    setData(old => ({ ...old, cashCustomers: [...(old.cashCustomers || []), customer] }))
    setCompanyId(customer.id)
    setCashCustomerDraft({ id: '', name: '', addr: '', gst: '' })
    setCashCustomerOpen(false)
    setMessage(`${name} added to the customer list.`)
  }

  function openInvoiceNumberEditor() {
    setInvoiceNumberInput(activeInvoice.startsWith('Bill ') ? '' : activeInvoice)
    setInvoiceNumberOpen(true)
  }

  function saveInvoiceNumber(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextInvoice = invoiceNumberInput.trim()
    if (!companyId || !nextInvoice) return
    const ownKeys = new Set([invoiceKey, ...(!isCash && activeBillId === '1' ? [legacyInvoiceKey] : [])])
    const duplicate = Object.entries(data.bills).some(([key, value]) => !ownKeys.has(key) && value.trim().toLowerCase() === nextInvoice.toLowerCase())
    if (duplicate) {
      setMessage('That invoice number is already assigned to another bill.')
      return
    }
    setData(old => {
      const bills = { ...old.bills, [invoiceKey]: nextInvoice }
      if (!isCash && activeBillId === '1') bills[legacyInvoiceKey] = nextInvoice
      return { ...old, bills }
    })
    setInvoiceNumberOpen(false)
    setMessage(`Invoice number changed to ${nextInvoice}.`)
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
      id: uid(), co: companyId, month, billId: activeBillId, billType: mode,
      cn,
      date: manualEntry.date,
      loc: manualEntry.location.trim(),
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
    setManualEntry({ cn: '', date: '', pieces: '1', weight: '', location: '', amount: '', cargoType: '' })
    setMessage('Consignment saved.')
  }

  function saveEntryEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingEntry) return
    const cn = editingEntry.cn.trim()
    if (!cn || Number(editingEntry.amt) < 0) return
    const duplicate = data.entries.some(e => e.id !== editingEntry.id && e.cn.trim().toLowerCase() === cn.toLowerCase())
    if (duplicate && !confirm('This CN number already exists. Save the edited entry anyway?')) return
    setData(old => ({ ...old, entries: old.entries.map(e => e.id === editingEntry.id ? { ...editingEntry, cn } : e) }))
    setEditingEntry(null)
    setMessage('Consignment updated.')
  }

  function deleteEntry(entry: Entry) {
    if (!confirm(`Delete consignment ${entry.cn}? This cannot be undone.`)) return
    setData(old => ({ ...old, entries: old.entries.filter(e => e.id !== entry.id) }))
    setSelectedEntryIds(current => {
      const next = new Set(current)
      next.delete(entry.id)
      return next
    })
    setMessage(`Consignment ${entry.cn} deleted.`)
  }

  function deleteSelectedEntries() {
    const selected = rows.filter(entry => selectedEntryIds.has(entry.id))
    if (!selected.length || !confirm(`Delete ${selected.length} selected consignment${selected.length === 1 ? '' : 's'}? This cannot be undone.`)) return
    const ids = new Set(selected.map(entry => entry.id))
    setData(old => ({ ...old, entries: old.entries.filter(entry => !ids.has(entry.id)) }))
    setSelectedEntryIds(new Set())
    setMessage(`${selected.length} consignment${selected.length === 1 ? '' : 's'} deleted.`)
  }

  function deleteActiveBill(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId || !activeInvoice || billNumberConfirmation.trim() !== activeInvoice) return
    if (!confirm(`Permanently delete bill ${activeInvoice} and all ${rows.length} consignments in it? This cannot be undone.`)) return
    const nextBillId = billIds.find(id => Number(id) > Number(activeBillId))
    const previousBillId = billIds.filter(id => Number(id) < Number(activeBillId)).at(-1)
    const selectedBillId = nextBillId || previousBillId || '1'
    setData(old => {
      const bills = { ...old.bills }
      const billDates = { ...(old.billDates || {}) }
      const nextInvoiceKey = nextBillId ? billInvoiceKey(companyId, month, nextBillId, mode) : ''
      const nextInvoice = nextInvoiceKey ? bills[nextInvoiceKey] : undefined
      const nextBillDate = nextInvoiceKey ? billDates[nextInvoiceKey] : undefined
      delete bills[invoiceKey]
      delete billDates[invoiceKey]
      if (!isCash && activeBillId === '1') delete bills[legacyInvoiceKey]
      if (nextBillId) {
        delete bills[nextInvoiceKey]
        delete billDates[nextInvoiceKey]
        if (nextInvoice) bills[invoiceKey] = nextInvoice
        if (nextBillDate) billDates[invoiceKey] = nextBillDate
        if (!isCash && activeBillId === '1' && nextInvoice) bills[legacyInvoiceKey] = nextInvoice
      }
      return {
        ...old,
        billDates,
        entries: old.entries.flatMap(e => {
          if (e.co !== companyId || e.month !== month || (e.billType || 'credit') !== mode) return [e]
          const entryBillId = e.billId || '1'
          if (entryBillId === activeBillId) return []
          if (nextBillId && entryBillId === nextBillId) return [{ ...e, billId: activeBillId }]
          return [e]
        }),
        bills,
      }
    })
    setActiveBillId(selectedBillId)
    setDeleteBillOpen(false)
    setBillNumberConfirmation('')
    setMessage(`Bill ${activeInvoice} and its consignments were deleted.`)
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
        additions.push({ id: uid(), co: companyId, month, billId: activeBillId, billType: mode, cn, date: parseDate(dateValue), loc: String(findValue(row,['location','destination','city','place']) || ''), distance: 0, pcs: Number(findValue(row,['piece','pieces','pcs']) || 1), wt: Number(findValue(row,['weight','wt']) || 0), type: String(findValue(row,['type','cargo']) || ''), amt, pod: false })
        added++
      }
      if (!additions.length) return old
      const withEntries = { ...old, entries: [...additions, ...old.entries] }
      return ensureInvoiceInData(withEntries)
    })
    setMessage(`Added ${added}, skipped ${skipped}`)
  }

  return <>
    <PageHead eyebrow={isCash ? 'Walk-in billing' : 'Billing desk'} title={isCash ? 'Cash bill entry' : 'Bill entry'} subtitle={isCash ? 'Create cash bills using the shared registered customer list.' : 'Add consignments manually or import a spreadsheet.'}/>
    <section className="card"><div className="row">
      <Field label={isCash ? 'Customer' : 'Company'}><select value={companyId} onChange={e => setCompanyId(e.target.value)}><option value="">Select {isCash ? 'customer' : 'company'}</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      {isCash && <button type="button" className="btn" onClick={() => setCashCustomerOpen(true)}><Plus size={15}/>Add walk-in customer</button>}
      <Field label="Billing month"><input type="month" value={month} onChange={e => setMonth(e.target.value)}/></Field>
      <Field label="Bill"><select value={activeBillId} onChange={e => setActiveBillId(e.target.value)}>{billIds.map(id => <option key={id} value={id}>Bill {id}</option>)}</select></Field>
      <button type="button" className="btn" onClick={generateNewBill} disabled={!companyId}>＋ Generate another {isCash ? 'cash bill' : 'bill'}</button>
      <span className="tag">{activeInvoice || 'Invoice on first save'}</span>
      <button type="button" className="btn" onClick={openInvoiceNumberEditor} disabled={!companyId}><Pencil size={15}/>Change invoice number</button>
      <button type="button" className="btn danger-btn" onClick={() => { setBillNumberConfirmation(''); setDeleteBillOpen(true) }} disabled={!activeInvoice}><Trash2 size={15}/>Delete bill</button>
    </div></section>
    <section className="card">
      <div className="head"><h2>New manual entry</h2></div>
      <form className="manual-entry-grid" onSubmit={addEntry}>
        <Field label="CN number *"><input required placeholder="Enter CN number" value={manualEntry.cn} onChange={e => setManualEntry({...manualEntry, cn:e.target.value})}/></Field>
        <Field label="Date"><input type="date" value={manualEntry.date} onChange={e => setManualEntry({...manualEntry, date:e.target.value})}/></Field>
        <Field label="No. of pieces"><input type="number" min="1" step="1" value={manualEntry.pieces} onChange={e => setManualEntry({...manualEntry, pieces:e.target.value})}/></Field>
        <Field label="Weight (kg)"><input type="number" min="0" step="0.01" placeholder="0.00" value={manualEntry.weight} onChange={e => setManualEntry({...manualEntry, weight:e.target.value})}/></Field>
        <Field label="Location"><input placeholder="Enter location" value={manualEntry.location} onChange={e => setManualEntry({...manualEntry, location:e.target.value})}/></Field>
        <Field label={isCash ? 'Select customer' : 'Select company'}><select value={companyId} onChange={e => setCompanyId(e.target.value)}><option value="">Select {isCash ? 'customer' : 'company'}</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Amount *"><input required type="number" min="0" step="0.01" placeholder="0.00" value={manualEntry.amount} onChange={e => setManualEntry({...manualEntry, amount:e.target.value})}/></Field>
        <Field label="Cargo type"><input placeholder="Document / Parcel" value={manualEntry.cargoType} onChange={e => setManualEntry({...manualEntry, cargoType:e.target.value})}/></Field>
        <Field label="Invoice number"><input readOnly value={activeInvoice || 'Generated on save'} className="readonly-field"/></Field>
        <div className="manual-actions"><button type="submit" className="btn primary" disabled={!companyId}><Plus size={16}/>Save entry</button></div>
      </form>
      {message && <p className="import-message">{message}</p>}
    </section>
    <section className="card"><div className="head"><div><h2>Import consignments</h2><p className="subtitle compact">Excel or CSV · columns matched by header · duplicates skipped</p></div><label className="btn"><Upload size={16}/>Choose file<input type="file" accept=".xlsx,.xls,.csv" className="hide" onChange={e => void importFile(e.target.files?.[0])}/></label></div>{message && <p className="import-message">{message}</p>}</section>
    <section className="card"><div className="head"><h2>Consignments · {rows.length}</h2><button type="button" className="btn danger-btn" onClick={deleteSelectedEntries} disabled={!selectedCount}><Trash2 size={15}/>Delete selected{selectedCount ? ` (${selectedCount})` : ''}</button></div><p className="subtitle compact">Select consignments to delete them together, or edit and delete them individually.</p>
      {rows.length ? <div className="tablebox entry-table"><table><thead><tr><th><input type="checkbox" aria-label="Select all consignments" checked={rows.length > 0 && selectedCount === rows.length} onChange={event => setSelectedEntryIds(event.target.checked ? new Set(rows.map(entry => entry.id)) : new Set())}/></th><th>CN</th><th>Date</th><th>Location</th><th>Pieces</th><th>Weight kg</th><th>Type</th><th>Freight</th><th>POD</th><th>Actions</th></tr></thead><tbody>{rows.map(e => <tr key={e.id}><td><input type="checkbox" aria-label={`Select consignment ${e.cn}`} checked={selectedEntryIds.has(e.id)} onChange={event => setSelectedEntryIds(current => { const next = new Set(current); if (event.target.checked) next.add(e.id); else next.delete(e.id); return next })}/></td><td>{e.cn}</td><td>{dateLabel(e.date)}</td><td>{e.loc || '—'}</td><td>{e.pcs}</td><td>{Number(e.wt || 0).toFixed(2)}</td><td>{e.type || '—'}</td><td>{money(e.amt)}</td><td>{e.pod ? 'Yes' : 'No'}</td><td><div className="entry-row-actions"><button className="btn compact-btn" onClick={() => setEditingEntry({ ...e })}><Pencil size={14}/>Edit</button><button className="icon-danger" title={`Delete consignment ${e.cn}`} onClick={() => deleteEntry(e)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div> : <div className="empty">No consignments for this company and month.</div>}
      {rows.length > 0 && <div className="totals"><Summary label="Freight" value={totals.freight}/><Summary label="Fuel surcharge" value={totals.fuel}/><Summary label={company?.ig ? 'IGST' : 'CGST'} value={company?.ig ? totals.gst : totals.gst/2}/>{!company?.ig && <Summary label="SGST" value={totals.gst/2}/>}<Summary label="Grand total" value={totals.total} strong/></div>}
    </section>
    {editingEntry && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setEditingEntry(null) }}><form className="modal" onSubmit={saveEntryEdit}>
      <div className="modal-head"><h2>Edit consignment</h2><button type="button" className="icon-btn" onClick={() => setEditingEntry(null)}><X size={18}/></button></div>
      <p className="subtitle compact">Update the entry details, then save your changes.</p>
      <div className="form-grid">
        <Field label="CN number *"><input required value={editingEntry.cn} onChange={e => setEditingEntry({ ...editingEntry, cn: e.target.value })}/></Field>
        <Field label="Date"><input type="date" value={editingEntry.date} onChange={e => setEditingEntry({ ...editingEntry, date: e.target.value })}/></Field>
        <Field label="Location"><input value={editingEntry.loc || ''} onChange={e => setEditingEntry({ ...editingEntry, loc: e.target.value })}/></Field>
        <Field label="Pieces"><input type="number" min="1" step="1" value={editingEntry.pcs} onChange={e => setEditingEntry({ ...editingEntry, pcs: Number(e.target.value) || 1 })}/></Field>
        <Field label="Weight (kg)"><input type="number" min="0" step="0.001" value={editingEntry.wt} onChange={e => setEditingEntry({ ...editingEntry, wt: Number(e.target.value) || 0 })}/></Field>
        <Field label="Cargo type"><input value={editingEntry.type} onChange={e => setEditingEntry({ ...editingEntry, type: e.target.value })}/></Field>
        <Field label="Freight amount"><input type="number" min="0" step="0.01" value={editingEntry.amt} onChange={e => setEditingEntry({ ...editingEntry, amt: Number(e.target.value) || 0 })}/></Field>
        <Field label="POD received"><select value={editingEntry.pod ? 'yes' : 'no'} onChange={e => setEditingEntry({ ...editingEntry, pod: e.target.value === 'yes' })}><option value="no">No</option><option value="yes">Yes</option></select></Field>
      </div>
      <div className="modal-actions"><button type="button" className="btn" onClick={() => setEditingEntry(null)}>Cancel</button><button className="btn primary"><Pencil size={15}/>Save changes</button></div>
    </form></div>}
    {deleteBillOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDeleteBillOpen(false) }}><form className="modal delete-bill-modal" onSubmit={deleteActiveBill}>
      <div className="modal-head"><h2>Delete bill</h2><button type="button" className="icon-btn" onClick={() => setDeleteBillOpen(false)}><X size={18}/></button></div>
      <p className="subtitle">This removes the selected bill and all of its consignments for {company?.name}, {monthLabel(month)}. Enter the bill number to confirm.</p>
      <div className="delete-bill-target"><span>Bill number</span><strong>{activeInvoice}</strong></div>
      <Field label="Type the bill number to continue"><input required autoComplete="off" value={billNumberConfirmation} onChange={e => setBillNumberConfirmation(e.target.value)} placeholder={activeInvoice}/></Field>
      <div className="modal-actions"><button type="button" className="btn" onClick={() => setDeleteBillOpen(false)}>Cancel</button><button className="btn danger-btn" disabled={billNumberConfirmation.trim() !== activeInvoice}><Trash2 size={15}/>Delete bill</button></div>
    </form></div>}
    {invoiceNumberOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setInvoiceNumberOpen(false) }}><form className="modal" onSubmit={saveInvoiceNumber}>
      <div className="modal-head"><h2>Change invoice number</h2><button type="button" className="icon-btn" onClick={() => setInvoiceNumberOpen(false)}><X size={18}/></button></div>
      <p className="subtitle compact">Set the invoice number for {company?.name}, {monthLabel(month)}, Bill {activeBillId}.</p>
      <Field label="Invoice number *"><input required autoComplete="off" value={invoiceNumberInput} onChange={e => setInvoiceNumberInput(e.target.value)} placeholder="MAA/178/2026"/></Field>
      <div className="modal-actions"><button type="button" className="btn" onClick={() => setInvoiceNumberOpen(false)}>Cancel</button><button className="btn primary"><Pencil size={15}/>Save invoice number</button></div>
    </form></div>}
    {cashCustomerOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setCashCustomerOpen(false) }}><form className="modal" onSubmit={addCashCustomer}>
      <div className="modal-head"><h2>Add walk-in customer</h2><button type="button" className="icon-btn" onClick={() => setCashCustomerOpen(false)}><X size={18}/></button></div>
      <p className="subtitle compact">This customer will be saved in the shared cash customer list for future bills.</p>
      <div className="form-grid"><Field label="Customer name *"><input required value={cashCustomerDraft.name} onChange={e => setCashCustomerDraft({ ...cashCustomerDraft, name: e.target.value })}/></Field><Field label="Address"><input value={cashCustomerDraft.addr} onChange={e => setCashCustomerDraft({ ...cashCustomerDraft, addr: e.target.value })}/></Field><Field label="GST number"><input value={cashCustomerDraft.gst} onChange={e => setCashCustomerDraft({ ...cashCustomerDraft, gst: e.target.value })}/></Field></div>
      <div className="modal-actions"><button type="button" className="btn" onClick={() => setCashCustomerOpen(false)}>Cancel</button><button className="btn primary"><Plus size={15}/>Add customer</button></div>
    </form></div>}
  </>
}

function findValue(row: Record<string, unknown>, names: string[]) {
  for (const [key, value] of Object.entries(row)) if (names.some(name => key.includes(name))) return value
  return ''
}

function parseDate(value: unknown): string {
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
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

const BILL_BRANCH = 'M/S MAA SARADA INTERNATIONAL'
const BILL_ADDRESS = 'ROOM NO. 7 , 109 LENIN SARANI KOLKATA 700 013'
const BILL_PHONE = '2215-6922,2283-7578'
const BILL_GSTIN = '19AFYPD7039M1ZL'
const BILL_PAN = 'AFYPD7039M'
const BILL_EMAIL_SENDER = 'dtdcdas@gmail.com'
const BILL_EMAIL_RECIPIENTS = ['somnathsikhdar500@gmail.com', 'somnath500@gmail.com', 'baidantikd@gmail.com']

function dateLabel(value: string) {
  if (!value) return ''
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN')
}

function defaultBillingDate(month: string) {
  if (!month) {
    const today = new Date()
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  }
  const [year, monthNumber] = month.split('-').map(Number)
  const lastDay = new Date(year, monthNumber, 0).getDate()
  return `${year}-${String(monthNumber).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
}

function numberWords(value: number): string {
  const ones = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen']
  const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety']
  const underThousand = (n: number): string => {
    if (n < 20) return ones[n]
    if (n < 100) return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`
    return `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${underThousand(n % 100)}` : ''}`
  }
  const chunk = (n: number): string => {
    if (n < 1000) return underThousand(n)
    if (n < 100000) return `${underThousand(Math.floor(n / 1000))} Thousand${n % 1000 ? ` ${underThousand(n % 1000)}` : ''}`
    if (n < 10000000) return `${chunk(Math.floor(n / 100000))} Lakh${n % 100000 ? ` ${chunk(n % 100000)}` : ''}`
    return `${chunk(Math.floor(n / 10000000))} Crore${n % 10000000 ? ` ${chunk(n % 10000000)}` : ''}`
  }
  return `${chunk(Math.max(0, Math.floor(value)))} Only`
}

function billHeader(pdf: jsPDF, company: Company, month: string, page: number, pageCount: number, billType: BillType = 'credit') {
  const width = pdf.internal.pageSize.getWidth()
  pdf.setTextColor(25, 35, 30)
  pdf.setDrawColor(20, 35, 142)
  pdf.setLineWidth(0.7)
  pdf.setFont('times', 'bold'); pdf.setFontSize(14); pdf.text('D T D C', width / 2, 12, { align: 'center' })
  if (pageCount) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.text(`Page ${page} of ${pageCount}`, width - 14, 10, { align: 'right' }) }
  pdf.setFontSize(11); pdf.text('MAA SARADA INTERNATIONAL', width / 2, 19, { align: 'center' })
  const billMonthLabel = 'BILL FOR THE MONTH OF'
  const billMonthValue = monthLabel(month)
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8)
  const billMonthLabelWidth = pdf.getTextWidth(billMonthLabel)
  pdf.setFont('helvetica', 'bold')
  const billMonthValueWidth = pdf.getTextWidth(billMonthValue)
  const billMonthGap = 1.5
  const billMonthStart = (width - billMonthLabelWidth - billMonthGap - billMonthValueWidth) / 2
  pdf.setFont('helvetica', 'normal'); pdf.text(billMonthLabel, billMonthStart, 26)
  pdf.setFont('helvetica', 'bold'); pdf.text(billMonthValue, billMonthStart + billMonthLabelWidth + billMonthGap, 26)
  pdf.setFontSize(8); pdf.text(billType === 'cash' ? 'CASH BILL' : 'CREDIT BILL', width - 14, 26, { align: 'right' })
  pdf.line(14, 30, width - 14, 30)
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7)
  pdf.text(`BRANCH : ${BILL_BRANCH}`, 16, 35)
  pdf.text(BILL_ADDRESS, 16, 39)
  pdf.text(`PHONE : ${BILL_PHONE}`, 16, 43)
  pdf.setFont('helvetica', 'bold'); pdf.text(`GSTIN - ${BILL_GSTIN}`, 16, 47)
  pdf.setDrawColor(175, 175, 175); pdf.setLineWidth(0.25); pdf.line(105, 31, 105, 49)
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.text("Buyer's Name", 108, 35)
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8); pdf.text(company.name || '', 108, 39)
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7)
  const addressLines = pdf.splitTextToSize(company.addr || '', width - 125).slice(0, 2)
  if (addressLines.length) pdf.text(addressLines, 108, 43)
  const gstY = 43 + Math.max(0, addressLines.length - 1) * 3.2
  pdf.setFont('helvetica', 'bold'); pdf.text(`GSTIN - ${company.gst || '—'}`, 108, gstY + 3)
  pdf.setLineWidth(0.7); pdf.setDrawColor(20, 35, 142); pdf.line(14, 51, width - 14, 51)
}

function BillsPage({ data, setData }: { data: BillingData; setData: React.Dispatch<React.SetStateAction<BillingData>> }) {
  const [companyId, setCompanyId] = useState(data.companies[0]?.id || data.cashCustomers?.[0]?.id || '')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [activeBillId, setActiveBillId] = useState('1')
  const [billType, setBillType] = useState<BillType>('credit')
  const isCash = billType === 'cash'
  const [search, setSearch] = useState('')
  const company = billingCustomer(data, companyId)
  const customers = isCash ? [...data.companies, ...(data.cashCustomers || [])] : data.companies
  const rows = data.entries
    .filter(e => e.co === companyId && e.month === month && (e.billType || 'credit') === billType && (e.billId || '1') === activeBillId)
    .sort((a, b) => a.date.localeCompare(b.date))
  const totals = calculateTotals(rows, company)
  const invoiceKey = billInvoiceKey(companyId, month, activeBillId, billType)
  const legacyInvoiceKey = `${companyId}|${month}`
  const billDate = data.billDates?.[invoiceKey] || defaultBillingDate(month)
  const invoice = !isCash && activeBillId === '1'
    ? (data.bills[legacyInvoiceKey] || data.bills[invoiceKey] || 'Not issued')
    : (data.bills[invoiceKey] || 'Not issued')
  const billIds = Array.from(new Set([
    '1',
    ...data.entries.filter(e => e.co === companyId && e.month === month && (e.billType || 'credit') === billType).map(e => e.billId || '1'),
    ...Object.keys(data.bills).filter(key => isCash ? key.startsWith(`${companyId}|${month}|cash|`) : key.startsWith(`${companyId}|${month}|`) && key.split('|').length === 3).map(key => key.split('|')[isCash ? 3 : 2]),
  ])).sort((a, b) => Number(a) - Number(b))

  function downloadXlsx() {
    const sheet = XLSX.utils.json_to_sheet(rows.map((e,i) => ({ '#':i+1, 'CN no.':e.cn, 'Booking date':e.date, Destination:e.loc, Pieces:e.pcs, Weight:e.wt, Type:e.type, Freight:e.amt })))
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, sheet, 'Bill')
    XLSX.writeFile(workbook, `${invoice.replaceAll('/','-')}.xlsx`)
  }

  function downloadBillPdf() {
    if (!company || !rows.length) return
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const totals = calculateTotals(rows, company)
    const roundedTotal = Math.round(totals.total)
    const coin = roundedTotal - totals.total
    autoTable(pdf, {
      startY: 54,
      margin: { top: 54, left: 14, right: 14, bottom: 14 },
      head: [['SL', 'DATE', 'CONSIGN NO.', 'WEIGHT', 'DESTINATION', 'AMOUNT']],
      body: rows.map((entry, index) => [String(index + 1), dateLabel(entry.date), entry.cn, Number(entry.wt || 0).toFixed(3), entry.loc || '', Number(entry.amt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })]),
      styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 1.8, textColor: [30, 35, 32], lineColor: [210, 214, 210], lineWidth: 0.15 },
      headStyles: { fillColor: [255, 255, 255], textColor: [20, 25, 23], fontStyle: 'bold', lineWidth: 0.55, lineColor: [20, 35, 142] },
      columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 24 }, 2: { cellWidth: 37 }, 3: { cellWidth: 19, halign: 'right' }, 4: { cellWidth: 'auto' }, 5: { cellWidth: 24, halign: 'right' } },
      didDrawPage: (hook) => billHeader(pdf, company, month, hook.pageNumber, 0, billType),
    })

    let y = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 54
    if (y > 218) {
      pdf.addPage()
      billHeader(pdf, company, month, pdf.getNumberOfPages(), 0, billType)
      y = 58
    } else y += 8
    const width = pdf.internal.pageSize.getWidth()
    const left = 14
    const pdfMoney = (amount: number) => `Rs. ${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    const taxRows: [string, string][] = company.ig
      ? [[`IGST @ ${Number(company.tax ?? 18).toFixed(2)}%`, totals.gst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })]]
      : [
          [`CGST @ ${Number(company.tax ?? 18) / 2}%`, (totals.gst / 2).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })],
          [`SGST @ ${Number(company.tax ?? 18) / 2}%`, (totals.gst / 2).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })],
        ]
    const rowsSummary: [string, string, string, string][] = [
      ['Invoice No.', invoice, 'Total', pdfMoney(totals.freight)],
      ['Date', dateLabel(billDate), `Fuel Charges @ ${Number(company.fuel || 0).toFixed(2)}%`, pdfMoney(totals.fuel)],
      ['HSN/SAC No. 996812 - Courier Service', '', taxRows[0][0], pdfMoney(totals.gst / (company.ig ? 1 : 2))],
      [`PAN No. ${BILL_PAN}`, '', ...(company.ig ? ['', ''] as [string, string] : [taxRows[1][0], pdfMoney(totals.gst / 2)] as [string, string])],
      ['', '', 'Coin', pdfMoney(coin)],
      ['', '', `Rupees ${numberWords(roundedTotal)}`, ''],
      ['', '', 'GRAND TOTAL', pdfMoney(roundedTotal)],
    ]
    autoTable(pdf, {
      startY: y,
      margin: { left, right: 14, top: 56, bottom: 14 },
      body: rowsSummary,
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 8, cellPadding: { top: 0.8, bottom: 0.8, left: 1.4, right: 1.4 }, textColor: [25, 35, 30] },
      columnStyles: { 0: { cellWidth: 54 }, 1: { cellWidth: 36, halign: 'right' }, 2: { cellWidth: 58 }, 3: { cellWidth: 'auto', halign: 'right' } },
      didParseCell: (hook) => {
        if ((hook.row.index === 2 || hook.row.index === 3) && hook.column.index === 0) hook.cell.colSpan = 2
        if (hook.row.index === rowsSummary.length - 2 && hook.column.index === 2) hook.cell.colSpan = 2
        if (hook.column.index === 1 && hook.row.index === 0) hook.cell.styles.fontStyle = 'bold'
        if (hook.row.index === rowsSummary.length - 1 && hook.column.index >= 2) hook.cell.styles.fontStyle = 'bold'
        if (hook.row.index === rowsSummary.length - 2 && hook.column.index === 2) hook.cell.styles.fontStyle = 'italic'
        if (hook.row.index === rowsSummary.length - 1 && hook.column.index === 2) hook.cell.styles.lineWidth = { top: 0.25 }
      },
      didDrawPage: (hook) => billHeader(pdf, company, month, hook.pageNumber, 0, billType),
    })
    let footerY = ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 12
    if (footerY > 260) {
      pdf.addPage()
      billHeader(pdf, company, month, pdf.getNumberOfPages(), 0, billType)
      footerY = 60
    }
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(25, 35, 30)
    pdf.text('Checked by __________________', 14, footerY)
    pdf.text('E. & O. E', width - 14, footerY, { align: 'right' })
    pdf.text('* All payment should be made by a/c payee drawn in favour of', 14, footerY + 10)
    pdf.setFont('helvetica', 'bold'); pdf.text(BILL_BRANCH, 14, footerY + 15)
    const pageCount = pdf.getNumberOfPages()
    for (let page = 1; page <= pageCount; page += 1) {
      pdf.setPage(page)
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.setTextColor(25, 35, 30)
      pdf.text(`Page ${page} of ${pageCount}`, width - 14, 10, { align: 'right' })
    }
    pdf.save(`${invoice.replaceAll('/','-')}.pdf`)
  }

  function emailBill() {
    if (!company || !rows.length) return
    downloadBillPdf()
    const subject = `${invoice} - ${company.name} - ${monthLabel(month)} ${isCash ? 'Cash' : 'Credit'} Bill`
    const body = `Please attach the downloaded bill PDF before sending. Send from ${BILL_EMAIL_SENDER}.`
    window.location.href = `mailto:${BILL_EMAIL_RECIPIENTS.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  const visible = data.entries.filter(e => !search || e.cn.toLowerCase().includes(search.toLowerCase()) || billingCustomer(data, e.co)?.name.toLowerCase().includes(search.toLowerCase()))
  return <>
    <PageHead eyebrow="Invoice desk" title="Bills &amp; invoices" subtitle="Review totals and export or print a monthly bill."/>
    <section className="card">
      <div className="row">
        <Field label="Bill type"><select value={billType} onChange={e => { setBillType(e.target.value as BillType); setActiveBillId('1') }}><option value="credit">Credit bill</option><option value="cash">Cash bill</option></select></Field>
        <Field label="Customer"><select value={companyId} onChange={e => { setCompanyId(e.target.value); setActiveBillId('1') }}><option value="">Select customer</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Billing month"><input type="month" value={month} onChange={e => { setMonth(e.target.value); setActiveBillId('1') }}/></Field>
        <Field label="Bill"><select value={activeBillId} onChange={e => setActiveBillId(e.target.value)}>{billIds.map(id => <option key={id} value={id}>Bill {id}</option>)}</select></Field>
        <Field label="Bill date"><input type="date" value={billDate} onChange={e => setData(old => ({ ...old, billDates: { ...(old.billDates || {}), [invoiceKey]: e.target.value } }))}/></Field>
        <div className="actions bill-actions"><button className="btn" onClick={() => window.print()}><Printer size={16}/>Print</button><button className="btn primary" onClick={downloadBillPdf} disabled={!rows.length}><Download size={16}/>{isCash ? 'Download cash bill PDF' : 'Download credit bill PDF'}</button><button className="btn" onClick={emailBill} disabled={!rows.length}><Mail size={16}/>Email bill</button><button className="btn" onClick={downloadXlsx} disabled={!rows.length}><Download size={16}/>Download xlsx</button></div>
      </div>
      <p className="subtitle compact">Select credit or cash bills to preview, print, email, or download. The customer list includes registered companies and stays shared with Cash bill entry.</p>
    </section>
    {company && rows.length ? <article className="bill">
      <div className="bill-page-heading"><b>D T D C</b><span>MAA SARADA INTERNATIONAL</span><div>{isCash ? 'CASH BILL' : 'CREDIT BILL'} · BILL FOR THE MONTH OF <strong>{monthLabel(month)}</strong></div></div>
      <div className="bill-parties"><section className="bill-branch"><b>BRANCH : {BILL_BRANCH}</b><span>{BILL_ADDRESS}</span><span>PHONE : {BILL_PHONE}</span><strong>GSTIN - {BILL_GSTIN}</strong></section><section className="bill-buyer"><span>Buyer's Name</span><b>{company.name}</b><span>{company.addr}</span><strong>GSTIN - {company.gst || '—'}</strong></section></div>
      <div className="bill-table-wrap"><table className="bill-table"><thead><tr><th>SL</th><th>DATE</th><th>CONSIGN NO.</th><th>WEIGHT</th><th>DESTINATION</th><th>AMOUNT</th></tr></thead><tbody>{rows.map((e,i)=><tr key={e.id}><td>{i+1}</td><td>{dateLabel(e.date)}</td><td>{e.cn}</td><td>{Number(e.wt || 0).toFixed(3)}</td><td>{e.loc || ''}</td><td>{Number(e.amt || 0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>)}</tbody></table></div>
      <div className="bill-summary">
        <div className="bill-summary-meta"><span>Invoice No. <b>{invoice}</b></span><span>Date <b>{dateLabel(billDate)}</b></span><span>HSN/SAC No. 996812 - Courier Service</span><span>PAN No. {BILL_PAN}</span></div>
        <div className="bill-summary-values">
          <span>Total <b>{money(totals.freight)}</b></span>
          <span>Fuel Charges @ {Number(company.fuel || 0).toFixed(2)}% <b>{money(totals.fuel)}</b></span>
          {company.ig ? <span>IGST @ {Number(company.tax ?? 18).toFixed(2)}% <b>{money(totals.gst)}</b></span> : <><span>CGST @ {Number(company.tax ?? 18)/2}% <b>{money(totals.gst/2)}</b></span><span>SGST @ {Number(company.tax ?? 18)/2}% <b>{money(totals.gst/2)}</b></span></>}
          <span>Coin <b>{money(Math.round(totals.total)-totals.total)}</b></span>
          <span className="bill-words">Rupees {numberWords(Math.round(totals.total))}</span>
          <strong>GRAND TOTAL <b>{money(Math.round(totals.total))}</b></strong>
        </div>
      </div>
      <div className="bill-foot"><span>Checked by __________________</span><span>E. &amp; O. E</span><p>* All payment should be made by a/c payee drawn in favour of<br/><b>{BILL_BRANCH}</b></p></div>
    </article> : <section className="card"><div className="empty">Select a company and month with consignments to preview the bill.</div></section>}
  </>
}

function CompaniesPage({ data, setData }: { data: BillingData; setData: React.Dispatch<React.SetStateAction<BillingData>> }) {
  const [editing, setEditing] = useState<Company | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [bulkRows, setBulkRows] = useState<Array<Company & { fuelEnabled: boolean }>>([])
  const [bulkMessage, setBulkMessage] = useState('')
  function open(company?: Company) { setEditing(company ? { ...company } : { id:'',code:'',name:'',addr:'',gst:'',phone:'',fuel:0,tax:18,ig:false }); setShowModal(true) }
  function save(event: React.FormEvent) {
    event.preventDefault(); if (!editing) return
    const company = { ...editing, name:editing.name.trim(), id:editing.id || uid() }
    setData(old => ({ ...old, companies: editing.id ? old.companies.map(c => c.id === company.id ? company : c) : [...old.companies, company] }))
    setShowModal(false)
  }
  function remove(company: Company) {
    if (!confirm(`Delete ${company.name} and all its bill entries?`)) return
    setData(old => ({ ...old, companies:old.companies.filter(c=>c.id!==company.id), entries:old.entries.filter(e=>e.co!==company.id), bills:Object.fromEntries(Object.entries(old.bills).filter(([key])=>!key.startsWith(company.id+'|'))), billDates:Object.fromEntries(Object.entries(old.billDates || {}).filter(([key])=>!key.startsWith(company.id+'|'))) }))
  }
  async function readCompaniesFile(file?: File) {
    if (!file) return
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
      if (rows.length < 2) { setBulkRows([]); setBulkMessage('The CSV needs a header row and at least one company.'); return }
      const key = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
      const headers = rows[0].map(key)
      const column = (...names: string[]) => headers.findIndex(header => names.includes(header))
      const nameCol = column('companyname', 'name', 'customername')
      if (nameCol < 0) { setBulkRows([]); setBulkMessage('Add a Company name column to the CSV and upload it again.'); return }
      const codeCol = column('customercode', 'code', 'customercode')
      const addressCol = column('address', 'addr')
      const gstCol = column('gstnumber', 'gstin', 'gst')
      const imported = rows.slice(1).map(row => ({
        code: String(row[codeCol] ?? '').trim(), name: String(row[nameCol] ?? '').trim(),
        addr: String(row[addressCol] ?? '').trim(), gst: String(row[gstCol] ?? '').trim(), phone: '',
        id: '', ig: false, fuel: 0, fuelEnabled: false, tax: 18,
      })).filter(company => company.name)
      setBulkRows(imported)
      setBulkMessage(imported.length ? `${imported.length} companies ready to review.` : 'No company names found in the CSV.')
    } catch {
      setBulkRows([])
      setBulkMessage('Could not read that file. Please upload a valid CSV.')
    }
  }
  function saveBulkCompanies() {
    if (!bulkRows.length) return
    const known = new Set(data.companies.flatMap(company => [company.name.trim().toLowerCase(), company.code.trim().toLowerCase()].filter(Boolean)))
    const additions: Company[] = []
    bulkRows.forEach(row => {
      const nameKey = row.name.trim().toLowerCase()
      const codeKey = row.code.trim().toLowerCase()
      if (known.has(nameKey) || (codeKey && known.has(codeKey))) return
      known.add(nameKey)
      if (codeKey) known.add(codeKey)
      const { fuelEnabled, ...company } = row
      additions.push({ ...company, id: uid(), fuel: fuelEnabled ? Number(row.fuel) || 0 : 0 })
    })
    setData(old => ({ ...old, companies: [...old.companies, ...additions] }))
    setBulkRows([])
    setBulkMessage(`${additions.length} companies saved${additions.length < bulkRows.length ? `; ${bulkRows.length - additions.length} duplicate${bulkRows.length - additions.length === 1 ? '' : 's'} skipped` : ''}.`)
  }
  return <>
    <PageHead eyebrow="Party master" title="Companies" subtitle="Register and maintain credit company accounts." action={<button className="btn primary" onClick={()=>open()}><Plus size={16}/>Register company</button>}/>
    <section className="card">
      <div className="head"><div><h2>Register companies in bulk</h2><p className="subtitle">Upload a CSV with company details, review the tax and fuel settings, then save the list.</p></div><label className="btn"><Upload size={15}/>Upload CSV<input hidden type="file" accept=".csv,text/csv" onChange={e=>{void readCompaniesFile(e.target.files?.[0]);e.currentTarget.value=''}}/></label></div>
      <p className="setting-preview">CSV columns: Company name (required), Customer code, Address, GST number. Existing companies with the same name or code are skipped.</p>
      {bulkMessage && <p className="setting-preview" role="status">{bulkMessage}</p>}
      {bulkRows.length > 0 && <>
        <div className="tablebox" style={{marginTop:16}}><table><thead><tr><th>Company name</th><th>Customer code</th><th>Address</th><th>GST number</th><th>Tax type</th><th>Fuel surcharge</th></tr></thead><tbody>{bulkRows.map((company,index)=><tr key={`${company.code}-${index}`}><td>{company.name}</td><td>{company.code || '—'}</td><td>{company.addr || '—'}</td><td>{company.gst || '—'}</td><td><select aria-label={`Tax type for ${company.name}`} value={company.ig?'igst':'split'} onChange={e=>setBulkRows(current=>current.map((row,rowIndex)=>rowIndex===index?{...row,ig:e.target.value==='igst'}:row))}><option value="split">CGST + SGST</option><option value="igst">IGST</option></select></td><td><div style={{display:'flex',gap:6,alignItems:'center'}}><select aria-label={`Fuel surcharge setting for ${company.name}`} value={company.fuelEnabled?'yes':'no'} onChange={e=>setBulkRows(current=>current.map((row,rowIndex)=>rowIndex===index?{...row,fuelEnabled:e.target.value==='yes',fuel:e.target.value==='yes'?row.fuel:0}:row))}><option value="no">No</option><option value="yes">Yes</option></select>{company.fuelEnabled&&<input aria-label={`Fuel surcharge percentage for ${company.name}`} type="number" min="0.01" step="0.01" value={company.fuel||''} placeholder="%" onChange={e=>setBulkRows(current=>current.map((row,rowIndex)=>rowIndex===index?{...row,fuel:Number(e.target.value)}:row))}/>}</div></td></tr>)}</tbody></table></div>
        <div className="modal-actions"><button type="button" className="btn" onClick={()=>{setBulkRows([]);setBulkMessage('Upload cancelled.')}}>Cancel upload</button><button type="button" className="btn primary" onClick={saveBulkCompanies} disabled={bulkRows.some(company=>company.fuelEnabled&&company.fuel<=0)}>Save {bulkRows.length} companies</button></div>
      </>}
    </section>
    <section className="card">{data.companies.length?<div className="company-grid">{data.companies.map(c=><article className="company-card" key={c.id}><div className="company-top"><div className="company-mark">{c.name.slice(0,1).toUpperCase()}</div><div><h3>{c.name}</h3><span>{c.code || 'No customer code'}</span></div></div><p>{c.addr || 'No address'}<br/>GSTIN: {c.gst || '—'}<br/>Phone: {c.phone || '—'}</p><div className="company-actions"><button className="btn" onClick={()=>open(c)}>Edit</button><button className="icon-danger" title="Delete company" onClick={()=>remove(c)}><Trash2 size={16}/></button></div></article>)}</div>:<div className="empty">No companies registered yet.</div>}</section>
    {showModal&&editing&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowModal(false)}}><form className="modal" onSubmit={save}><div className="modal-head"><h2>{editing.id?'Edit company':'Register company'}</h2><button type="button" className="icon-btn" onClick={()=>setShowModal(false)}><X size={18}/></button></div><p className="subtitle compact">Company details appear on the bill.</p><div className="form-grid"><Field label="Customer code"><input value={editing.code} onChange={e=>setEditing({...editing,code:e.target.value})}/></Field><Field label="Company name *"><input required value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})}/></Field><Field label="Address"><input value={editing.addr} onChange={e=>setEditing({...editing,addr:e.target.value})}/></Field><Field label="GST number"><input value={editing.gst} onChange={e=>setEditing({...editing,gst:e.target.value})}/></Field><Field label="Fuel surcharge %"><input type="number" step="0.01" value={editing.fuel} onChange={e=>setEditing({...editing,fuel:Number(e.target.value)})}/></Field><Field label="GST %"><input type="number" step="0.01" value={editing.tax} onChange={e=>setEditing({...editing,tax:Number(e.target.value)})}/></Field><Field label="Tax type"><select value={editing.ig?'true':'false'} onChange={e=>setEditing({...editing,ig:e.target.value==='true'})}><option value="false">CGST + SGST</option><option value="true">IGST</option></select></Field></div><div className="modal-actions"><button type="button" className="btn" onClick={()=>setShowModal(false)}>Cancel</button><button className="btn primary">Save company</button></div></form></div>}
  </>
}

function ReportsPage({ data }: { data: BillingData }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [companyId, setCompanyId] = useState('')

  const monthEntries = data.entries.filter(e => e.month === month && (!companyId || e.co === companyId))
  const companyIds = Array.from(new Set(monthEntries.map(e => e.co)))
  const rows = companyIds.map(id => {
    const company = billingCustomer(data, id)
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
    pdf.text(companyId ? `Customer: ${billingCustomer(data, companyId)?.name || ''}` : 'Customer: All customers', 14, 30)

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
      <Field label="Customer"><select value={companyId} onChange={e => setCompanyId(e.target.value)}><option value="">All customers</option>{[...data.companies, ...(data.cashCustomers || [])].map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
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
  return <><PageHead eyebrow="Workspace" title="Settings &amp; backup" subtitle="Manage invoice numbering and protect your local data."/><section className="card"><h2>Invoice settings</h2><div className="row settings-row"><span className="setting-preview">Format: MAA/175/2026, with the number increasing for each bill</span></div></section><section className="card"><h2>Data backup</h2><p className="subtitle">Your data is stored in this browser. Download a backup regularly.</p><div className="actions"><button className="btn" onClick={backup}><Download size={16}/>Download backup</button><button className="btn" onClick={()=>restoreRef.current?.click()}><Upload size={16}/>Restore backup</button><input ref={restoreRef} type="file" accept=".json" className="hide" onChange={e=>restore(e.target.files?.[0])}/></div></section></>
}
