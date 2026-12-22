"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Utensils, ShoppingCart, Package, Search, Star, MapPin, Clock, CheckCircle2, TrendingUp } from "lucide-react"
import { referenceUsdToPi } from "@/lib/pricing"

const suppliers = [
  {
    id: "1",
    name: "Rwanda Fresh Foods Ltd",
    category: "Meal Programs",
    rating: 4.8,
    reviews: 156,
    location: "Kigali, Rwanda",
    delivery: "Next day",
    products: ["Breakfast packages", "Lunch meals", "Snacks", "Fresh produce"],
    minOrder: "50 meals",
    verified: true,
  },
  {
    id: "2",
    name: "East Africa Catering Services",
    category: "Bulk Catering",
    rating: 4.9,
    reviews: 243,
    location: "Nairobi, Kenya",
    delivery: "Same day available",
    products: ["School meals", "Event catering", "Weekly meal plans", "Special diets"],
    minOrder: "100 meals",
    verified: true,
  },
  {
    id: "3",
    name: "School Supplies Hub",
    category: "Educational Supplies",
    rating: 4.7,
    reviews: 189,
    location: "Kampala, Uganda",
    delivery: "2-3 days",
    products: ["Stationery", "Cleaning supplies", "Sports equipment", "Lab materials"],
    minOrder: "1000 Pi",
    verified: true,
  },
  {
    id: "4",
    name: "Healthy Meals Initiative",
    category: "Nutritious Meals",
    rating: 4.9,
    reviews: 312,
    location: "Dar es Salaam, Tanzania",
    delivery: "Next day",
    products: ["Balanced meals", "Vegetarian options", "Protein-rich meals", "Fruit packages"],
    minOrder: "30 meals",
    verified: true,
  },
]

const catalogProducts = [
  {
    id: "1",
    name: "Student Lunch Package",
    supplier: "Rwanda Fresh Foods Ltd",
    supplierId: "1",
    priceUsd: 2.5,
    unit: "per meal",
    image: "/placeholder.svg?height=200&width=200",
    inStock: true,
  },
  {
    id: "2",
    name: "Breakfast Set (30 meals)",
    supplier: "East Africa Catering",
    supplierId: "2",
    priceUsd: 65,
    unit: "per set",
    image: "/placeholder.svg?height=200&width=200",
    inStock: true,
  },
  {
    id: "3",
    name: "Stationery Bundle",
    supplier: "School Supplies Hub",
    supplierId: "3",
    priceUsd: 45,
    unit: "per bundle",
    image: "/placeholder.svg?height=200&width=200",
    inStock: true,
  },
  {
    id: "4",
    name: "Weekly Meal Plan (100 students)",
    supplier: "Healthy Meals Initiative",
    supplierId: "4",
    priceUsd: 1200,
    unit: "per week",
    image: "/placeholder.svg?height=200&width=200",
    inStock: true,
  },
  { id: "5", name: "Fresh Fruit Box", supplier: "Rwanda Fresh Foods Ltd", supplierId: "1", priceUsd: 18, unit: "per box", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "6", name: "Healthy Snack Pack", supplier: "Rwanda Fresh Foods Ltd", supplierId: "1", priceUsd: 12, unit: "per pack", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "7", name: "School Tea Break", supplier: "Rwanda Fresh Foods Ltd", supplierId: "1", priceUsd: 30, unit: "per group", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "8", name: "School Lunch Buffet", supplier: "East Africa Catering", supplierId: "2", priceUsd: 180, unit: "per event", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "9", name: "Weekly School Catering", supplier: "East Africa Catering", supplierId: "2", priceUsd: 420, unit: "per week", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "10", name: "Special Diet Meal Plan", supplier: "East Africa Catering", supplierId: "2", priceUsd: 95, unit: "per plan", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "11", name: "Exercise Books Pack", supplier: "School Supplies Hub", supplierId: "3", priceUsd: 22, unit: "per pack", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "12", name: "Classroom Cleaning Kit", supplier: "School Supplies Hub", supplierId: "3", priceUsd: 38, unit: "per kit", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "13", name: "School Sports Equipment", supplier: "School Supplies Hub", supplierId: "3", priceUsd: 140, unit: "per set", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "14", name: "Balanced Student Meal", supplier: "Healthy Meals Initiative", supplierId: "4", priceUsd: 4.5, unit: "per meal", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "15", name: "Vegetarian Meal Package", supplier: "Healthy Meals Initiative", supplierId: "4", priceUsd: 5, unit: "per meal", image: "/placeholder.svg?height=200&width=200", inStock: true },
  { id: "16", name: "Protein & Fruit Package", supplier: "Healthy Meals Initiative", supplierId: "4", priceUsd: 7.5, unit: "per package", image: "/placeholder.svg?height=200&width=200", inStock: true },
]

type FoodOrder = {
  id: string
  productIds: string[]
  itemNames: string[]
  supplier: string
  totalUsd: string
  totalPi: string
  status: "open" | "completed" | "cancelled"
  paymentId?: string
}

export function FoodSupplies() {
  const [activeTab, setActiveTab] = useState("browse")
  const [cart, setCart] = useState<string[]>([])
  const [quantities, setQuantities] = useState<Record<string, number | "">>({})
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedSupplier, setSelectedSupplier] = useState<string | null>(null)
  const [orders, setOrders] = useState<FoodOrder[]>([])
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem("edupay-suppliers-orders")
      if (saved) setOrders(JSON.parse(saved))
    } catch { /* Optional local order history only. */ }
  }, [])

  useEffect(() => {
    const onPayment = (event: Event) => {
      const detail = (event as CustomEvent<{ serviceId?: string; paymentId?: string; orderId?: string }>).detail
      if (detail.serviceId !== "suppliers" || !detail.paymentId) return
      setOrders(current => {
        const orderId = detail.orderId || selectedOrderId
        const next = current.map(order => order.id === orderId
          ? { ...order, status: "completed" as const, paymentId: detail.paymentId }
          : order)
        try { localStorage.setItem("edupay-suppliers-orders", JSON.stringify(next)) } catch { /* Optional local order history only. */ }
        return next
      })
      setCart([])
      setSelectedOrderId(null)
      setActiveTab("orders")
      try { sessionStorage.removeItem("edupay-suppliers-context") } catch { /* Optional UI context only. */ }
    }
    window.addEventListener("edupay-service-payment-complete", onPayment)
    return () => window.removeEventListener("edupay-service-payment-complete", onPayment)
  }, [selectedOrderId])

  const addToCart = (productId: string) => {
    const quantity = Math.max(1, Math.min(500, typeof quantities[productId] === "number" ? quantities[productId] : 1))
    setCart(current => [...current, ...Array.from({ length: quantity }, () => productId)])
  }
  const removeFromCart = (productId: string) => setCart(current => {
    const index = current.indexOf(productId)
    return index === -1 ? current : current.filter((_, itemIndex) => itemIndex !== index)
  })
  const updateCartQuantity = (productId: string, quantity: number) => {
    const nextQuantity = Math.max(0, Math.min(500, quantity || 0))
    setCart(current => {
      const withoutProduct = current.filter(id => id !== productId)
      return nextQuantity > 0 ? [...withoutProduct, ...Array.from({ length: nextQuantity }, () => productId)] : withoutProduct
    })
    setQuantities(current => ({ ...current, [productId]: Math.max(1, nextQuantity || 1) }))
  }
  const saveOrders = (next: FoodOrder[]) => {
    setOrders(next)
    try { localStorage.setItem("edupay-suppliers-orders", JSON.stringify(next)) } catch { /* Optional local order history only. */ }
  }
  const makeOrder = (): FoodOrder | null => {
    const items = cart.map(productId => catalogProducts.find(product => product.id === productId)).filter(Boolean)
    if (!items.length) return null
    const uniqueItems = [...new Map(items.map(item => [item!.id, item!])).values()]
    const totalUsd = items.reduce((total, item) => total + (item?.priceUsd || 0), 0).toFixed(2)
    return {
      id: `food-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      productIds: cart,
      itemNames: uniqueItems.map(item => `${item.name} (${cart.filter(id => id === item.id).length})`),
      supplier: [...new Set(uniqueItems.map(item => item.supplier))].join(", "),
      totalUsd,
      totalPi: referenceUsdToPi(totalUsd),
      status: "open",
    }
  }
  const saveContext = (order: FoodOrder) => {
    try {
      const nextContext = {
        orderId: order.id,
        orderName: order.itemNames.join(", "),
        supplier: order.supplier,
        totalUsd: order.totalUsd,
        totalPi: order.totalPi,
      }
      sessionStorage.setItem("edupay-suppliers-context", JSON.stringify(nextContext))
      window.dispatchEvent(new CustomEvent("edupay-service-context-updated", { detail: { serviceId: "suppliers", context: nextContext } }))
    } catch { /* Optional service context only. */ }
  }
  const cancelOrder = () => {
    if (selectedOrderId) saveOrders(orders.filter(order => order.id !== selectedOrderId))
    setCart([])
    setSelectedOrderId(null)
    try { sessionStorage.removeItem("edupay-suppliers-context") } catch { /* Optional UI context only. */ }
    setActiveTab("browse")
  }
  const checkoutCart = () => {
    const existing = selectedOrderId ? orders.find(order => order.id === selectedOrderId && order.status === "open") : null
    const order = existing || makeOrder()
    if (!order) return
    if (!existing) saveOrders([...orders, order])
    setSelectedOrderId(order.id)
    saveContext(order)
    document.getElementById("pi-service-checkout")?.scrollIntoView({ behavior: "smooth", block: "center" })
  }
  const saveAndStartAnother = () => {
    const order = makeOrder()
    if (!order) return
    saveOrders([...orders, order])
    setCart([])
    setSelectedOrderId(null)
    try { sessionStorage.removeItem("edupay-suppliers-context") } catch { /* Optional service context only. */ }
    setActiveTab("browse")
  }
  const selectOrder = (order: FoodOrder) => {
    if (order.status !== "open") return
    setSelectedOrderId(order.id)
    setCart(order.productIds)
    saveContext(order)
  }

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
              <Utensils className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Food & Supplies</h1>
              <p className="text-muted-foreground">Suppliers delivering to schools across East Africa</p>
            </div>
          </div>
          <Badge variant="secondary" className="gap-1">
            <Package className="w-3 h-3" />
            Pay suppliers in Pi on GCV
          </Badge>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-3 max-w-md">
            <TabsTrigger value="browse">Browse</TabsTrigger>
            <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
            <TabsTrigger value="orders">
              My Orders
              {cart.length > 0 && (
                <Badge variant="secondary" className="ml-2 h-5 w-5 p-0 flex items-center justify-center">
                  {cart.length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Browse Products */}
          <TabsContent value="browse" className="space-y-6">
            {/* Search */}
            <Card>
              <CardContent className="pt-6">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="Search for meals, supplies, or products..."
                      className="pl-10"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <Button>Search</Button>
                </div>
              </CardContent>
            </Card>

            {selectedSupplier && (() => {
              const supplier = suppliers.find(item => item.id === selectedSupplier)
              return supplier ? (
                <Card className="border-primary/30 bg-primary/5">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle>{supplier.name} services</CardTitle>
                        <p className="mt-1 text-sm text-muted-foreground">Hitamo service ushaka, hanyuma wandike umubare w’abanyeshuri uyishyirire muri cart.</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => setSelectedSupplier(null)}>Show all</Button>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    {supplier.products.map(product => <Badge key={product} variant="secondary" className="px-3 py-2">{product}</Badge>)}
                  </CardContent>
                </Card>
              ) : null
            })()}

            {/* Popular Products */}
            <div>
              <h2 className="text-2xl font-bold mb-4">
                {selectedSupplier ? `${suppliers.find(item => item.id === selectedSupplier)?.name} services` : "Popular Products"}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {catalogProducts
                  .filter(product => !selectedSupplier || product.supplierId === selectedSupplier)
                  .filter(product => !searchQuery || `${product.name} ${product.supplier}`.toLowerCase().includes(searchQuery.toLowerCase()))
                  .map((product) => (
                  <Card key={product.id} className="overflow-hidden">
                    <img
                      src={product.image || "/placeholder.svg"}
                      alt={product.name}
                      className="w-full h-48 object-cover"
                    />
                    <CardContent className="p-4">
                      <h3 className="font-semibold mb-1 line-clamp-2">{product.name}</h3>
                      <p className="text-sm text-muted-foreground mb-2">{product.supplier}</p>
                      <div className="flex items-baseline gap-1 mb-3">
                        <span className="text-xl font-bold text-primary">USD {product.priceUsd.toFixed(2)}</span>
                        <span className="text-sm text-muted-foreground">{product.unit} · {referenceUsdToPi(product.priceUsd.toFixed(2))} Pi reference</span>
                      </div>
                      {product.inStock ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Label htmlFor={`quantity-${product.id}`} className="text-xs text-muted-foreground">Number of students</Label>
                            <Input
                              id={`quantity-${product.id}`}
                              type="number"
                              min={1}
                              max={500}
                              className="h-8 w-20"
                              value={quantities[product.id] ?? 1}
                              onChange={(event) => {
                                const rawValue = event.target.value
                                setQuantities(current => ({
                                  ...current,
                                  [product.id]: rawValue === "" ? "" : Math.min(500, Math.max(0, Number(rawValue) || 0)),
                                }))
                              }}
                            />
                          </div>
                          <Button className="w-full" size="sm" onClick={() => addToCart(product.id)} disabled={cart.includes(product.id)}>
                          {cart.includes(product.id) ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 mr-2" />
                              Added ({cart.filter(id => id === product.id).length})
                            </>
                          ) : (
                            <>
                              <ShoppingCart className="w-4 h-4 mr-2" />
                              Add to Cart
                            </>
                          )}
                          </Button>
                        </div>
                      ) : (
                        <Button className="w-full" size="sm" disabled>
                          Out of Stock
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* Categories */}
            <div>
              <h2 className="text-2xl font-bold mb-4">Shop by Category</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {["Meal Programs", "Snacks & Beverages", "School Supplies", "Cleaning Products"].map((category) => (
                  <Card key={category} className="hover:border-primary transition-colors cursor-pointer">
                    <CardContent className="p-6 text-center">
                      <Package className="w-8 h-8 text-primary mx-auto mb-2" />
                      <h3 className="font-semibold">{category}</h3>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </TabsContent>

          {/* Suppliers */}
          <TabsContent value="suppliers" className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold mb-4">Verified Suppliers</h2>
              <div className="grid gap-4">
                {suppliers.map((supplier) => (
                  <Card key={supplier.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <CardTitle className="text-xl">{supplier.name}</CardTitle>
                            {supplier.verified && (
                              <Badge variant="secondary" className="gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Verified
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Star className="w-4 h-4 fill-primary text-primary" />
                              <span className="font-medium">{supplier.rating}</span>
                              <span>({supplier.reviews} reviews)</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <MapPin className="w-4 h-4" />
                              {supplier.location}
                            </div>
                            <div className="flex items-center gap-1">
                              <Clock className="w-4 h-4" />
                              {supplier.delivery}
                            </div>
                          </div>
                        </div>
                        <Badge>{supplier.category}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div>
                          <Label className="text-sm font-medium">Products</Label>
                          <div className="flex flex-wrap gap-2 mt-2">
                            {supplier.products.map((product, idx) => (
                              <Badge key={idx} variant="outline">
                                {product}
                              </Badge>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-muted-foreground">Minimum order: {supplier.minOrder}</span>
                        <Button size="sm" onClick={() => { setSelectedSupplier(supplier.id); setActiveTab("browse") }}>View Products</Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </TabsContent>

          {/* Orders */}
          <TabsContent value="orders" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Shopping Cart</CardTitle>
              </CardHeader>
              <CardContent>
                {cart.length === 0 ? (
                  <div className="text-center py-8">
                    <ShoppingCart className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground mb-4">Your cart is empty</p>
                    <Button onClick={() => setActiveTab("browse")}>Browse Products</Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {[...new Set(cart)].map((productId) => {
                      const product = catalogProducts.find((p) => p.id === productId)
                      const quantity = cart.filter(id => id === productId).length
                      return product ? (
                        <div key={productId} className="flex items-center gap-4 p-4 border rounded-lg">
                          <img
                            src={product.image || "/placeholder.svg"}
                            alt={product.name}
                            className="w-20 h-20 object-cover rounded"
                          />
                          <div className="flex-1">
                            <h3 className="font-semibold">{product.name}</h3>
                            <p className="text-sm text-muted-foreground">{product.supplier}</p>
                            <div className="mt-2 flex items-center gap-2">
                              <Label htmlFor={`cart-quantity-${product.id}`} className="text-xs text-muted-foreground">Students</Label>
                              <Input
                                id={`cart-quantity-${product.id}`}
                                type="number"
                                min={0}
                                max={500}
                                className="h-8 w-20"
                                value={quantity}
                                onChange={(event) => updateCartQuantity(product.id, Number(event.target.value))}
                              />
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-primary">USD {(product.priceUsd * quantity).toFixed(2)}</p>
                            <p className="text-xs text-muted-foreground">{referenceUsdToPi((product.priceUsd * quantity).toFixed(2))} Pi reference</p>
                            <p className="text-sm text-muted-foreground">{product.unit}</p>
                            <Button variant="ghost" size="sm" className="mt-2" onClick={() => removeFromCart(productId)}>Remove one</Button>
                          </div>
                        </div>
                      ) : null
                    })}
                    <div className="border-t pt-4">
                      <div className="flex justify-between items-center mb-4">
                        <span className="font-semibold">Total:</span>
                        <span className="text-right text-2xl font-bold text-primary">
                          {cart
                            .reduce((total, id) => {
                              const product = catalogProducts.find((p) => p.id === id)
                              return total + (product ? product.priceUsd : 0)
                            }, 0)
                            .toFixed(2)} USD
                          <span className="block text-sm font-normal text-muted-foreground">{referenceUsdToPi(cart.reduce((total, id) => total + (catalogProducts.find((p) => p.id === id)?.priceUsd ?? 0), 0).toFixed(2))} Pi community reference</span>
                        </span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                      <Button className="w-full" size="lg" onClick={checkoutCart}>
                        <TrendingUp className="w-4 h-4 mr-2" />
                        Continue to Pi test checkout
                      </Button>
                      <Button className="w-full" size="lg" variant="secondary" onClick={saveAndStartAnother}>
                        Save order & start another
                      </Button>
                      <Button className="w-full" size="lg" variant="outline" onClick={cancelOrder}>Cancel order</Button>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold mb-4">Open orders</h2>
                <Card>
                  <CardContent className="p-6">
                    {orders.filter(order => order.status === "open").length === 0 ? (
                      <div className="text-center text-muted-foreground py-4">
                        <Package className="w-12 h-12 mx-auto mb-3 opacity-50" />
                        <p>No unpaid orders</p>
                      </div>
                    ) : (
                      <div className="grid gap-3">
                        {orders.filter(order => order.status === "open").map(order => (
                          <div key={order.id} className={`rounded-lg border p-4 ${selectedOrderId === order.id ? "border-primary bg-primary/5" : ""}`}>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <p className="font-semibold">{order.itemNames.join(", ")}</p>
                                <p className="text-sm text-muted-foreground">{order.supplier}</p>
                                <p className="mt-1 text-sm font-medium text-primary">USD {order.totalUsd} · {order.totalPi} Pi reference</p>
                              </div>
                              <Button size="sm" onClick={() => selectOrder(order)}>
                                {selectedOrderId === order.id ? "Selected for payment" : "Select this order"}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div>
                <h2 className="text-2xl font-bold mb-4">Completed orders</h2>
                <Card>
                  <CardContent className="p-6">
                    {orders.filter(order => order.status === "completed").length === 0 ? (
                      <p className="text-center text-muted-foreground">No completed orders yet</p>
                    ) : (
                      <div className="grid gap-3">
                        {orders.filter(order => order.status === "completed").map(order => (
                          <div key={order.id} className="rounded-lg border border-green-600/30 bg-green-50/60 p-4">
                            <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                              <div>
                                <p className="font-semibold">{order.itemNames.join(", ")}</p>
                                <p className="text-sm text-muted-foreground">{order.supplier}</p>
                                <p className="mt-1 text-sm">USD {order.totalUsd} · {order.totalPi} Pi reference</p>
                              </div>
                              <Badge variant="secondary" className="w-fit gap-1 text-green-700"><CheckCircle2 className="h-3 w-3" /> Paid / completed</Badge>
                            </div>
                            {order.paymentId && <p className="mt-2 break-all text-xs text-muted-foreground">Payment ID: {order.paymentId}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
