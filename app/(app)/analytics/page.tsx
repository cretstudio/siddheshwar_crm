"use client"

import { useState,useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DateRangeFilter } from "@/components/date-range-filter"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
} from "recharts"
import { TrendingUp, TrendingDown, DollarSign, Users, ShoppingCart, Calendar, Target, Zap, Award } from "lucide-react"
import { apiFetch } from "@/lib/api-client"

interface AnalyticsData {
  salesTrend: Array<{
    date: string
    sales: number
    orders: number
    customers: number
  }>
  categoryPerformance: Array<{
    name: string
    sales: number
    profit: number
    margin: number
  }>
  customerSegments: Array<{
    name: string
    value: number
    color: string
  }>
  hourlyData: Array<{
    hour: string
    sales: number
    customers: number
  }>
  productCorrelation: Array<{
    product1: string
    product2: string
    correlation: number
    frequency: number
  }>
  customerSatisfactionScore: number
}

// Initial empty state
const initialData: AnalyticsData = {
  salesTrend: [],
  categoryPerformance: [],
  customerSegments: [],
  hourlyData: [],
  productCorrelation: [],
  customerSatisfactionScore: 0
}

export default function AnalyticsPage() {
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData>(initialData)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
  })
  const [selectedMetric, setSelectedMetric] = useState("sales")

  useEffect(() => {
    const fetchAnalyticsData = async () => {
      try {
        const [salesResponse, categoriesResponse, customersResponse, hourlyResponse, correlationResponse] = await Promise.all([
          apiFetch(`/api/reports/sales?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}`),
          apiFetch('/api/products/categories'),
          apiFetch('/api/customers/segments'),
          apiFetch('/api/reports/hourly'),
          apiFetch('/api/reports/correlation'),
        ])

        const [salesData, categoriesData, customersData, hourlyData, correlationData] = await Promise.all([
          salesResponse.json(),
          categoriesResponse.json(),
          customersResponse.json(),
          hourlyResponse.json(),
          correlationResponse.json(),
        ])

        setAnalyticsData({
          salesTrend: salesData,
          categoryPerformance: categoriesData,
          customerSegments: customersData,
          hourlyData: hourlyData,
          productCorrelation: correlationData,
          customerSatisfactionScore: 4.2 
        })
        setIsLoading(false)
      } catch (err) {
        setError('Failed to fetch analytics data')
        setIsLoading(false)
      }
    }

    fetchAnalyticsData()
  }, [dateRange])

  // Calculate KPIs from real data
  const totalSales = analyticsData.salesTrend.reduce((sum, day) => sum + day.sales, 0)
  const totalOrders = analyticsData.salesTrend.reduce((sum, day) => sum + day.orders, 0)
  const avgOrderValue = totalOrders > 0 ? totalSales / totalOrders : 0
  const salesGrowth = analyticsData.salesTrend.length >= 2 
    ? ((analyticsData.salesTrend[analyticsData.salesTrend.length - 1].sales - 
        analyticsData.salesTrend[0].sales) / 
        analyticsData.salesTrend[0].sales) * 100 
    : 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Advanced Analytics</h1>
          <p className="text-muted-foreground">Deep insights into your business performance</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline">Export Report</Button>
          <Button>Schedule Report</Button>
        </div>
      </div>

      {/* Date Range Filter */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Date Range</Label>
              <DateRangeFilter
                from={dateRange.startDate}
                to={dateRange.endDate}
                onChange={(from, to) => setDateRange({ ...dateRange, startDate: from, endDate: to })}
              />
            </div>
            <div className="space-y-2">
              <Label>Metric</Label>
              <Select value={selectedMetric} onValueChange={setSelectedMetric}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sales">Sales Revenue</SelectItem>
                  <SelectItem value="orders">Order Count</SelectItem>
                  <SelectItem value="customers">Customer Count</SelectItem>
                  <SelectItem value="profit">Profit Margin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button className="w-full">Update Analytics</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalSales.toLocaleString()}</div>
            <div className="flex items-center text-xs text-green-600">
              <TrendingUp className="h-3 w-3 mr-1" />+{salesGrowth.toFixed(1)}% from last week
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Order Value</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${avgOrderValue.toFixed(2)}</div>
            <div className="flex items-center text-xs text-green-600">
              <TrendingUp className="h-3 w-3 mr-1" />
              +2.3% from last week
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Conversion Rate</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{(totalOrders / analyticsData.salesTrend.length).toFixed(1)}%</div>
            <div className="flex items-center text-xs text-red-600">
              <TrendingDown className="h-3 w-3 mr-1" />
              {totalOrders > 0 && analyticsData.salesTrend.length > 1 && 
                `-${((totalOrders / analyticsData.salesTrend.length - totalOrders / analyticsData.salesTrend[0].orders) * 100).toFixed(1)}% from last week`}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Customer Lifetime Value</CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(totalSales / analyticsData.salesTrend.length).toFixed(2)}</div>
            <div className="flex items-center text-xs text-green-600">
              <TrendingUp className="h-3 w-3 mr-1" />
              {analyticsData.salesTrend.length > 1 && 
                `+${(((totalSales / analyticsData.salesTrend.length) / (analyticsData.salesTrend[0].sales / analyticsData.salesTrend.length) - 1) * 100).toFixed(1)}% from last month`}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="trends" className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="trends">Trends</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="patterns">Patterns</TabsTrigger>
          <TabsTrigger value="forecasting">Forecasting</TabsTrigger>
        </TabsList>

        <TabsContent value="trends">
          <div className="grid gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Sales Trend Analysis</CardTitle>
                <CardDescription>Revenue, orders, and customer trends over time</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <LineChart data={analyticsData.salesTrend}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis yAxisId="left" />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="sales" stroke="#8884d8" strokeWidth={2} />
                    <Line yAxisId="right" type="monotone" dataKey="orders" stroke="#82ca9d" strokeWidth={2} />
                    <Line yAxisId="right" type="monotone" dataKey="customers" stroke="#ffc658" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Hourly Performance</CardTitle>
                <CardDescription>Sales and customer activity by hour of day</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={analyticsData.hourlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="hour" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="sales" stackId="1" stroke="#8884d8" fill="#8884d8" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="categories">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Category Performance</CardTitle>
                <CardDescription>Sales and profit by product category</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={analyticsData.categoryPerformance}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="sales" fill="#8884d8" />
                    <Bar dataKey="profit" fill="#82ca9d" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Profit Margins</CardTitle>
                <CardDescription>Profitability analysis by category</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {analyticsData.categoryPerformance.map((category) => (
                    <div key={category.name} className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{category.name}</p>
                        <p className="text-sm text-muted-foreground">${category.sales.toLocaleString()} sales</p>
                      </div>
                      <div className="text-right">
                        <Badge
                          variant={
                            category.margin > 30 ? "default" : category.margin > 20 ? "secondary" : "destructive"
                          }
                        >
                          {category.margin.toFixed(1)}%
                        </Badge>
                        <p className="text-sm text-muted-foreground">${category.profit.toLocaleString()} profit</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="customers">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Customer Segments</CardTitle>
                <CardDescription>Distribution of customer types</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={analyticsData.customerSegments}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {analyticsData.customerSegments.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Customer Insights</CardTitle>
                <CardDescription>Key customer metrics and behaviors</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">2.3</div>
                    <div className="text-sm text-muted-foreground">Avg Visits/Month</div>
                  </div>
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-green-600">$127</div>
                    <div className="text-sm text-muted-foreground">Avg Spend/Visit</div>
                  </div>
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-purple-600">68%</div>
                    <div className="text-sm text-muted-foreground">Retention Rate</div>
                  </div>
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-orange-600">{analyticsData.customerSatisfactionScore}</div>
                    <div className="text-sm text-muted-foreground">Satisfaction Score</div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-medium">Top Customer Behaviors</h4>
                  <div className="space-y-2">
                    {analyticsData.customerSegments.map((segment) => (
                      <div key={segment.name} className="flex justify-between items-center">
                        <span className="text-sm">{segment.name}</span>
                        <Badge>{segment.value}%</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="patterns">
          <div className="grid gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Product Correlation Analysis</CardTitle>
                <CardDescription>Products frequently bought together</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <ScatterChart data={analyticsData.productCorrelation}>
                    <CartesianGrid />
                    <XAxis dataKey="correlation" name="Correlation" />
                    <YAxis dataKey="frequency" name="Frequency" />
                    <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                    <Scatter dataKey="frequency" fill="#8884d8" />
                  </ScatterChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Seasonal Patterns</CardTitle>
                <CardDescription>Identify seasonal trends and opportunities</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {analyticsData.hourlyData.map((hour) => (
                    <div key={hour.hour} className="text-center p-4 border rounded-lg">
                      <div className="font-medium">{hour.hour}</div>
                      <div className="text-sm text-muted-foreground">Sales: ${hour.sales.toLocaleString()}</div>
                      <div className="text-lg font-bold text-green-600">+{(hour.sales / totalSales * 100).toFixed(1)}% of total</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="forecasting">
          <Card>
            <CardHeader>
              <CardTitle>Sales Forecasting</CardTitle>
              <CardDescription>Predictive analytics for future performance</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <h4 className="font-medium mb-4">Next 30 Days Forecast</h4>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center p-3 border rounded">
                      <div>
                        <div className="font-medium">Projected Revenue</div>
                        <div className="text-sm text-muted-foreground">Based on current trends</div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-green-600">${(totalSales * 1.1).toLocaleString()}</div>
                        <div className="text-sm text-muted-foreground">±${(totalSales * 0.1).toLocaleString()}</div>
                      </div>
                    </div>
                    <div className="flex justify-between items-center p-3 border rounded">
                      <div>
                        <div className="font-medium">Expected Orders</div>
                        <div className="text-sm text-muted-foreground">Estimated transaction count</div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-blue-600">{Math.round(totalOrders * 1.05)}</div>
                        <div className="text-sm text-muted-foreground">±{Math.round(totalOrders * 0.05)}</div>
                      </div>
                    </div>
                    <div className="flex justify-between items-center p-3 border rounded">
                      <div>
                        <div className="font-medium">New Customers</div>
                        <div className="text-sm text-muted-foreground">Predicted acquisitions</div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-purple-600">{Math.round(analyticsData.salesTrend.length * 0.02)}</div>
                        <div className="text-sm text-muted-foreground">±{Math.round(analyticsData.salesTrend.length * 0.01)}</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-medium mb-4">Recommendations</h4>
                  <div className="space-y-3">
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded">
                      <div className="font-medium text-blue-800">Inventory Alert</div>
                      <div className="text-sm text-blue-600">
                        Restock Electronics category - projected 23% increase in demand
                      </div>
                    </div>
                    <div className="p-3 bg-green-50 border border-green-200 rounded">
                      <div className="font-medium text-green-800">Marketing Opportunity</div>
                      <div className="text-sm text-green-600">
                        Target VIP customers with weekend promotions for 15% revenue boost
                      </div>
                    </div>
                    <div className="p-3 bg-orange-50 border border-orange-200 rounded">
                      <div className="font-medium text-orange-800">Staffing Suggestion</div>
                      <div className="text-sm text-orange-600">
                        Schedule additional staff for Saturday 5-7 PM peak hours
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
