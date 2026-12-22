"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Home, MapPin, Users, Star, Building, Search } from "lucide-react"
import { referenceUsdToPi } from "@/lib/pricing"

const accommodations = [
  {
    id: "1",
    name: "University Hostel - Kigali Campus",
    type: "Student Dormitory",
    location: "Kigali, Rwanda",
    country: "Rwanda",
    priceUsd: 150,
    capacity: "4 students per room",
    rating: 4.5,
    available: true,
    image: "/placeholder.svg?height=200&width=300",
    amenities: ["WiFi", "Study Room", "Kitchen", "Security"],
    distance: "0.5 km from campus",
  },
  {
    id: "2",
    name: "Teachers' Residence - Nyamirambo",
    type: "Teacher Housing",
    location: "Nyamirambo, Kigali",
    country: "Rwanda",
    priceUsd: 300,
    capacity: "1-2 bedrooms",
    rating: 4.8,
    available: true,
    image: "/placeholder.svg?height=200&width=300",
    amenities: ["WiFi", "Parking", "Utilities Included", "Quiet Area"],
    distance: "2 km from school",
  },
  {
    id: "3",
    name: "Student Hostel - Nairobi University",
    type: "Student Dormitory",
    location: "Nairobi, Kenya",
    country: "Kenya",
    priceUsd: 180,
    capacity: "2-3 students per room",
    rating: 4.3,
    available: true,
    image: "/placeholder.svg?height=200&width=300",
    amenities: ["WiFi", "Cafeteria", "Laundry", "24/7 Security"],
    distance: "Walking distance",
  },
  {
    id: "4",
    name: "Faculty Apartments - Kampala",
    type: "Teacher Housing",
    location: "Kampala, Uganda",
    country: "Uganda",
    priceUsd: 280,
    capacity: "2 bedrooms",
    rating: 4.6,
    available: false,
    image: "/placeholder.svg?height=200&width=300",
    amenities: ["WiFi", "Furnished", "Gym Access", "Transport Nearby"],
    distance: "1.5 km from university",
  },
  {
    id: "5",
    name: "TVET Student Housing - Dar es Salaam",
    type: "Student Dormitory",
    location: "Dar es Salaam, Tanzania",
    country: "Tanzania",
    priceUsd: 140,
    capacity: "4 students per room",
    rating: 4.2,
    available: true,
    image: "/placeholder.svg?height=200&width=300",
    amenities: ["WiFi", "Study Area", "Kitchen", "Lockers"],
    distance: "On-campus",
  },
  {
    id: "6",
    name: "Teacher Complex - Butare",
    type: "Teacher Housing",
    location: "Butare, Rwanda",
    country: "Rwanda",
    priceUsd: 250,
    capacity: "1-3 bedrooms",
    rating: 4.7,
    available: true,
    image: "/placeholder.svg?height=200&width=300",
    amenities: ["WiFi", "Parking", "Garden", "Community Center"],
    distance: "1 km from schools",
  },
]

export function Accommodation() {
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedCountry, setSelectedCountry] = useState("all")
  const [selectedType, setSelectedType] = useState("all")
  const [activeTab, setActiveTab] = useState("browse")
  const [selectedAccommodation, setSelectedAccommodation] = useState<(typeof accommodations)[number] | null>(null)
  const [months, setMonths] = useState("1")
  const [occupants, setOccupants] = useState("1")
  const [locationDraft, setLocationDraft] = useState("")
  const [userListings, setUserListings] = useState<Array<(typeof accommodations)[number]>>([])
  const [bookings, setBookings] = useState<Array<{ id: string; name: string; location: string; totalUsd: string; totalPi: string; status: "pending" | "completed"; paymentId?: string }>>([])

  useEffect(() => {
    try {
      const saved = localStorage.getItem("edupay-accommodation-listings")
      if (saved) setUserListings(JSON.parse(saved))
    } catch { /* Optional local listing storage only. */ }
    try {
      const saved = localStorage.getItem("edupay-accommodation-bookings")
      if (saved) setBookings(JSON.parse(saved))
    } catch { /* Optional local booking history only. */ }
    const onPayment = (event: Event) => {
      const detail = (event as CustomEvent<{ serviceId?: string; paymentId?: string; orderId?: string }>).detail
      if (detail.serviceId !== "accommodation" || !detail.paymentId) return
      setBookings(current => {
        const fallbackId = [...current].reverse().find(booking => booking.status === "pending")?.id
        const targetId = detail.orderId || fallbackId
        const next = current.map(booking => booking.id === targetId ? { ...booking, status: "completed" as const, paymentId: detail.paymentId } : booking)
        try { localStorage.setItem("edupay-accommodation-bookings", JSON.stringify(next)) } catch { /* Optional local booking history only. */ }
        return next
      })
      setSelectedAccommodation(null)
      try { sessionStorage.removeItem("edupay-accommodation-context") } catch { /* Optional service context only. */ }
    }
    window.addEventListener("edupay-service-payment-complete", onPayment)
    return () => window.removeEventListener("edupay-service-payment-complete", onPayment)
  }, [])

  const submitListing = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const file = data.get("image") as File | null
    const createListing = (image: string) => {
      const priceUsd = Number(data.get("price")) || 0
      const listing = {
        id: `user-${Date.now()}`,
        name: String(data.get("propertyName") || "New accommodation listing"),
        type: String(data.get("propertyType") || "Private Room"),
        location: String(data.get("location") || "Location pending"),
        country: String(data.get("location") || "Location pending").split(",").pop()?.trim() || "Other",
        priceUsd,
        capacity: String(data.get("capacity") || "Capacity not specified"),
        rating: 0,
        available: true,
        image: image || "/placeholder.svg?height=200&width=300",
        amenities: String(data.get("amenities") || "").split(",").map(item => item.trim()).filter(Boolean),
        distance: String(data.get("distance") || "Distance not specified"),
      }
      setUserListings(current => {
        const next = [...current, listing]
        try { localStorage.setItem("edupay-accommodation-listings", JSON.stringify(next)) } catch { /* Optional local listing storage only. */ }
        return next
      })
      form.reset()
      setActiveTab("browse")
    }
    if (file && file.size > 0) {
      const reader = new FileReader()
      reader.onload = () => createListing(typeof reader.result === "string" ? reader.result : "")
      reader.readAsDataURL(file)
    } else createListing("")
  }

  const bookAccommodation = (accommodation: (typeof accommodations)[number]) => {
    const safeMonths = Math.min(12, Math.max(1, Number.parseInt(months, 10) || 1))
    const safeOccupants = Math.min(10, Math.max(1, Number.parseInt(occupants, 10) || 1))
    const totalUsd = (accommodation.priceUsd * safeMonths * safeOccupants).toFixed(2)
    const booking = {
      id: `stay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: accommodation.name,
      location: accommodation.location,
      totalUsd,
      totalPi: referenceUsdToPi(totalUsd),
      status: "pending" as const,
    }
    setBookings(current => {
      const next = [...current, booking]
      try { localStorage.setItem("edupay-accommodation-bookings", JSON.stringify(next)) } catch { /* Optional local booking history only. */ }
      return next
    })
    setSelectedAccommodation(accommodation)
    try {
      sessionStorage.setItem("edupay-accommodation-context", JSON.stringify({
        bookingId: booking.id,
        routeName: accommodation.name,
        school: accommodation.location,
        country: `${safeMonths} month(s) · ${safeOccupants} occupant(s)`,
        price: `USD ${totalUsd} · ${booking.totalPi} Pi reference`,
      }))
      window.dispatchEvent(new CustomEvent("edupay-service-context-updated", { detail: { serviceId: "accommodation", context: { bookingId: booking.id, routeName: accommodation.name, school: accommodation.location, country: `${safeMonths} month(s) · ${safeOccupants} occupant(s)`, price: `USD ${totalUsd} · ${booking.totalPi} Pi reference` } } }))
    } catch { /* Optional service context only. */ }
    document.getElementById("pi-service-checkout")?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  const filteredAccommodations = [...accommodations, ...userListings].filter((acc) => {
    const matchesSearch =
      acc.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      acc.location.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCountry = selectedCountry === "all" || acc.country === selectedCountry
    const matchesType = selectedType === "all" || acc.type === selectedType
    return matchesSearch && matchesCountry && matchesType
  })

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 max-w-6xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
            <Home className="w-8 h-8 text-primary" />
            Accommodation Services
          </h1>
          <p className="text-muted-foreground text-pretty">Find housing for students and teachers across East Africa</p>
          <Badge variant="secondary" className="mt-2">
            Pay with Pi on GCV
          </Badge>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-3 lg:w-auto">
            <TabsTrigger value="browse">Browse</TabsTrigger>
            <TabsTrigger value="my-bookings">My Bookings</TabsTrigger>
            <TabsTrigger value="post-listing">Post Listing</TabsTrigger>
          </TabsList>

          <TabsContent value="browse" className="space-y-6">
            {/* Search and Filters */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Search className="w-5 h-5" />
                  Search Accommodation
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="search">Location or Name</Label>
                    <Input
                      id="search"
                      placeholder="Search by location..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="country">Country</Label>
                    <select
                      id="country"
                      className="w-full h-10 rounded-md border border-input bg-background px-3 py-2"
                      value={selectedCountry}
                      onChange={(e) => setSelectedCountry(e.target.value)}
                    >
                      <option value="all">All Countries</option>
                      <option value="Rwanda">Rwanda</option>
                      <option value="Kenya">Kenya</option>
                      <option value="Uganda">Uganda</option>
                      <option value="Tanzania">Tanzania</option>
                      <option value="Burundi">Burundi</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="type">Type</Label>
                    <select
                      id="type"
                      className="w-full h-10 rounded-md border border-input bg-background px-3 py-2"
                      value={selectedType}
                      onChange={(e) => setSelectedType(e.target.value)}
                    >
                      <option value="all">All Types</option>
                      <option value="Student Dormitory">Student Dormitory</option>
                      <option value="Teacher Housing">Teacher Housing</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t pt-4">
                  <div className="space-y-2"><Label htmlFor="stay-months">Number of months</Label><Input id="stay-months" type="text" inputMode="numeric" value={months} onChange={event => setMonths(event.target.value.replace(/\D/g, "").slice(0, 2))} /></div>
                  <div className="space-y-2"><Label htmlFor="stay-occupants">Number of students/occupants</Label><Input id="stay-occupants" type="text" inputMode="numeric" value={occupants} onChange={event => setOccupants(event.target.value.replace(/\D/g, "").slice(0, 2))} /></div>
                </div>
                <p className="text-xs text-muted-foreground">Hitamo amezi n’umubare w’abazaba muri accommodation mbere yo gukanda Book Now. Total ihita ibarwa kuri listing wahisemo.</p>
              </CardContent>
            </Card>

            {selectedAccommodation && <Card className="border-primary/30 bg-primary/5">
              <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="font-semibold">Selected: {selectedAccommodation.name}</p><p className="text-sm text-muted-foreground">{months || "—"} month(s) · {occupants || "—"} occupant(s) · Total: USD {(selectedAccommodation.priceUsd * (Number.parseInt(months, 10) || 1) * (Number.parseInt(occupants, 10) || 1)).toFixed(2)}</p></div>
                <Badge variant="secondary">Booking ready for Pi checkout</Badge>
              </CardContent>
            </Card>}

            {/* Accommodation Listings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAccommodations.map((acc) => (
                <Card key={acc.id} className="overflow-hidden">
                  <img src={acc.image || "/placeholder.svg"} alt={acc.name} className="w-full h-48 object-cover" />
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <CardTitle className="text-lg leading-tight mb-1">{acc.name}</CardTitle>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <MapPin className="w-4 h-4" />
                          {acc.location}
                        </div>
                      </div>
                      <Badge variant={acc.available ? "default" : "secondary"}>
                        {acc.available ? "Available" : "Full"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-4 mt-2">
                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                        <span className="text-sm font-medium">{acc.rating}</span>
                      </div>
                      <Badge variant="outline" className="text-xs">
                        {acc.type}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center gap-2 text-sm">
                        <Users className="w-4 h-4 text-muted-foreground" />
                        <span>{acc.capacity}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <Building className="w-4 h-4 text-muted-foreground" />
                        <span>{acc.distance}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {acc.amenities.map((amenity) => (
                        <Badge key={amenity} variant="secondary" className="text-xs">
                          {amenity}
                        </Badge>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t">
                      <div>
                        <div className="text-2xl font-bold text-primary">USD {acc.priceUsd.toFixed(2)}/month</div>
                        <div className="text-xs text-muted-foreground">{referenceUsdToPi(acc.priceUsd.toFixed(2))} Pi reference/month</div>
                      </div>
                      <Button disabled={!acc.available} onClick={() => bookAccommodation(acc)}>{acc.available ? "Book Now" : "Not Available"}</Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="my-bookings" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>My Bookings</CardTitle>
                <CardDescription>View and manage your accommodation bookings</CardDescription>
              </CardHeader>
              <CardContent>
                {bookings.length === 0 ? <div className="text-center py-12 text-muted-foreground">
                  <Home className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>You have no bookings</p>
                  <Button className="mt-4" onClick={() => setActiveTab("browse")}>Browse Accommodation</Button>
                </div> : <div className="space-y-3">
                  {bookings.map(booking => <div key={booking.id} className="rounded-lg border p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div><p className="font-semibold">{booking.name}</p><p className="text-sm text-muted-foreground">{booking.location}</p><p className="mt-1 text-sm">USD {booking.totalUsd} · {booking.totalPi} Pi reference</p></div>
                      <Badge variant={booking.status === "completed" ? "secondary" : "outline"}>{booking.status === "completed" ? "Paid / confirmed" : "Awaiting Pi payment"}</Badge>
                    </div>
                    {booking.paymentId && <p className="mt-2 break-all text-xs text-muted-foreground">Payment ID: {booking.paymentId}</p>}
                  </div>)}
                </div>}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="post-listing" className="space-y-4">
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="p-5">
                <h2 className="font-semibold">What is Post Listing for?</h2>
                <p className="mt-2 text-sm text-muted-foreground">This is for hostel owners, landlords, schools and accommodation partners. They can publish available rooms or apartments with location, monthly price, capacity, distance and amenities. Students and teachers can then compare verified options, choose where to stay and request a booking through EduPay.</p>
                <p className="mt-2 text-xs text-muted-foreground">Every listing should contain correct information. EduPay reviews listings before making them visible to users.</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Post Accommodation Listing</CardTitle>
                <CardDescription>List your property for students or teachers</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={submitListing} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="property-name">Property Name</Label>
                    <Input id="property-name" name="propertyName" required placeholder="Enter property name" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="property-type">Property Type</Label>
                    <select
                      id="property-type"
                      name="propertyType"
                      className="w-full h-10 rounded-md border border-input bg-background px-3 py-2"
                    >
                      <option>Student Dormitory</option>
                      <option>Teacher Housing</option>
                      <option>Shared Apartment</option>
                      <option>Private Room</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="location">Location</Label>
                    <div className="flex gap-2"><Input id="location" name="location" required placeholder="City, Country or coordinates" value={locationDraft} onChange={event => setLocationDraft(event.target.value)} /><Button type="button" variant="outline" onClick={() => { if (!navigator.geolocation) return; navigator.geolocation.getCurrentPosition(position => setLocationDraft(`${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`)) }}>Use current location</Button></div>
                    <div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Use GPS coordinates or enter a city and country.</p><a className="text-xs text-primary underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationDraft || "East Africa")}`} target="_blank" rel="noreferrer">Open Google Maps</a></div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="price">Monthly Rent (USD)</Label>
                    <Input id="price" name="price" type="text" inputMode="decimal" required placeholder="150" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="capacity">Capacity</Label>
                    <Input id="capacity" name="capacity" required placeholder="e.g. 2-4 students" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="distance">Distance to Campus</Label>
                    <Input id="distance" name="distance" required placeholder="e.g. 0.5 km" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="amenities">Amenities (comma separated)</Label>
                  <Input id="amenities" name="amenities" placeholder="WiFi, Kitchen, Study Room, Security" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="listing-image">Property Photo</Label>
                  <Input id="listing-image" name="image" type="file" accept="image/*" />
                  <p className="text-xs text-muted-foreground">Add a clear photo of the hotel, apartment, hostel or room.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <textarea
                    id="description"
                    name="description"
                    className="w-full min-h-24 rounded-md border border-input bg-background px-3 py-2"
                    placeholder="Describe your property..."
                  />
                </div>
                <Button type="submit" className="w-full">Submit Listing</Button>
                <p className="text-xs text-center text-muted-foreground">
                  Listings are reviewed before they become visible. Rental test payments are processed in Pi.
                </p>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
