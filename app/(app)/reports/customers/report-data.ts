export type Period = "today" | "week" | "month" | "year" | "custom"
type Customer = { id: string; name: string; joined: string }
type Order = { customerId: string; date: string; amount: number }
type WalletEntry = { date: string; type: "credit" | "refund" | "redeemed"; amount: number }
type Referral = { created: string; converted: string | null; rewarded: string | null; reward: number }
type Data = { customers: Customer[]; orders: Order[]; wallet: WalletEntry[]; referrals: Referral[] }
export const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

// Local, deterministic sample events; no customer or wallet API dependencies.
export function sampleData(today: string): Data {
  const names = ["Aarav Mehta", "Diya Shah", "Kabir Nair", "Ananya Iyer", "Vivaan Rao", "Meera Joshi", "Arjun Kapoor", "Ishita Bose"]
  const year = Number(today.slice(0, 4))
  const customers: Customer[] = names.map((name, index) => ({ id: `existing-${index}`, name, joined: `${year - 1}-12-01` }))
  const orders: Order[] = customers.map((customer) => ({ customerId: customer.id, date: `${year - 1}-12-15`, amount: 2500 }))
  const wallet: WalletEntry[] = []
  const referrals: Referral[] = []
  const end = new Date(`${today}T00:00:00`)
  let index = 0
  for (const day = new Date(year, 0, 1); day <= end; day.setDate(day.getDate() + 1), index++) {
    const date = dateKey(day)
    const id = `new-${index}`
    customers.push({ id, name: `${["Tara", "Rohan", "Saanvi", "Reyansh"][index % 4]} ${["Menon", "Das", "Desai", "Patel"][Math.floor(index / 4) % 4]}`, joined: date })
    if (index % 4 !== 0) orders.push({ customerId: id, date, amount: 1800 + index % 7 * 450 })
    for (let buyer = 0; buyer < 2 + index % 3; buyer++) orders.push({ customerId: `existing-${(index + buyer) % names.length}`, date, amount: 2400 + (index + buyer) % 9 * 650 })
    if (index > 7 && index % 3 === 0) orders.push({ customerId: `new-${index - 7}`, date, amount: 3200 })
    wallet.push({ date, type: "credit", amount: 200 }, { date, type: "redeemed", amount: 100 + index % 4 * 75 })
    if (index % 5 === 0) wallet.push({ date, type: "refund", amount: 500 })
    if (index % 2 === 0) {
      const converted = index % 6 !== 0 ? date : null
      const rewarded = converted && index % 4 === 0 ? date : null
      referrals.push({ created: date, converted, rewarded, reward: 250 })
      if (rewarded) wallet.push({ date, type: "credit", amount: 250 })
    }
  }
  return { customers, orders, wallet, referrals }
}

export function buildReport(data: Data, today: string, period: Period, customFrom: string, customTo: string) {
  const week = new Date(`${today}T00:00:00`)
  week.setDate(week.getDate() - (week.getDay() + 6) % 7)
  const from = period === "custom" ? customFrom : period === "today" ? today : period === "week" ? dateKey(week) : period === "month" ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`
  const to = period === "custom" ? customTo : today
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime()) && dateKey(new Date(`${value}T00:00:00`)) === value
  const validRange = validDate(from) && validDate(to) && from <= to && to <= today
  const inPeriod = (date: string | null) => Boolean(validRange && date && date >= from && date <= to)
  const seen = new Set<string>()
  const orders = [...data.orders].sort((a, b) => a.date.localeCompare(b.date)).map((order) => {
    const repeat = seen.has(order.customerId)
    seen.add(order.customerId)
    return { ...order, repeat }
  }).filter((order) => inPeriod(order.date))
  const buyers = new Set(orders.map((order) => order.customerId))
  const returning = new Set(orders.filter((order) => order.repeat).map((order) => order.customerId))
  const newCustomers = data.customers.filter((customer) => inPeriod(customer.joined))
  const revenue = orders.reduce((sum, order) => sum + order.amount, 0)
  const repeatRevenue = orders.filter((order) => order.repeat).reduce((sum, order) => sum + order.amount, 0)
  const topCustomers = data.customers.filter((customer) => buyers.has(customer.id)).map((customer) => {
    const purchases = orders.filter((order) => order.customerId === customer.id)
    return { id: customer.id, name: customer.name, orders: purchases.length, spend: purchases.reduce((sum, order) => sum + order.amount, 0) }
  }).sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name)).slice(0, 5)
  const entries = data.wallet.filter((entry) => inPeriod(entry.date))
  const amount = (type: WalletEntry["type"]) => entries.filter((entry) => entry.type === type).reduce((sum, entry) => sum + entry.amount, 0)
  const refunds = amount("refund")
  const credits = amount("credit") + refunds
  const redeemed = amount("redeemed")
  const created = data.referrals.filter((row) => inPeriod(row.created))
  const successful = data.referrals.filter((row) => inPeriod(row.converted)).length
  const rewards = data.referrals.filter((row) => inPeriod(row.rewarded)).reduce((sum, row) => sum + row.reward, 0)
  const convertedFromCreated = created.filter((row) => row.converted && row.converted <= to).length
  const monthly = validRange && (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400000 > 62
  const buckets = new Map<string, { date: string; newCustomers: number; returning: Set<string> }>()
  if (validRange) {
    const date = new Date(`${from}T00:00:00`)
    if (monthly) date.setDate(1)
    while (date <= new Date(`${to}T00:00:00`)) {
      const key = dateKey(date).slice(0, monthly ? 7 : 10)
      buckets.set(key, { date: key, newCustomers: 0, returning: new Set() })
      if (monthly) date.setMonth(date.getMonth() + 1)
      else date.setDate(date.getDate() + 1)
    }
  }
  newCustomers.forEach((customer) => { buckets.get(customer.joined.slice(0, monthly ? 7 : 10))!.newCustomers++ })
  orders.filter((order) => order.repeat).forEach((order) => buckets.get(order.date.slice(0, monthly ? 7 : 10))!.returning.add(order.customerId))
  return {
    from, to, validRange, monthly, newCustomers: newCustomers.length, repeatCustomers: returning.size, revenue,
    repeatRate: buyers.size ? returning.size / buyers.size * 100 : 0,
    newRevenue: revenue - repeatRevenue, repeatRevenue, topCustomers,
    behavior: { oneTime: buyers.size - returning.size, repeat: returning.size, averageOrders: buyers.size ? orders.length / buyers.size : 0, averageSpend: buyers.size ? revenue / buyers.size : 0 },
    wallet: { credits, redeemed, refunds, net: credits - redeemed },
    referral: { created: created.length, successful, rewards, conversion: created.length ? convertedFromCreated / created.length * 100 : 0 },
    trend: Array.from(buckets.values(), (row) => ({ date: row.date, newCustomers: row.newCustomers, returningCustomers: row.returning.size })),
  }
}
