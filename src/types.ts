export type Company = {
  id: string
  code: string
  name: string
  addr: string
  gst: string
  phone: string
  fuel: number
  tax: number
  ig: boolean
}

export type CashCustomer = {
  id: string
  name: string
  addr: string
  gst: string
}

export type Entry = {
  id: string
  co: string
  month: string
  billId?: string
  billType?: 'credit' | 'cash'
  cn: string
  date: string
  loc?: string
  distance?: number
  pcs: number
  wt: number
  type: string
  amt: number
  pod: boolean
}

export type BillingData = {
  companies: Company[]
  cashCustomers?: CashCustomer[]
  entries: Entry[]
  bills: Record<string, string>
  billDates?: Record<string, string>
  seq: Record<string, number>
  cashSeq?: Record<string, number>
  prefix: string
}
