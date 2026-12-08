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

export type Entry = {
  id: string
  co: string
  month: string
  billId?: string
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
  entries: Entry[]
  bills: Record<string, string>
  billDates?: Record<string, string>
  seq: Record<string, number>
  prefix: string
}
