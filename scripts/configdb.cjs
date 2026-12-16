// Enhanced database setup script with additional sample data
const { MongoClient } = require("mongodb")

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/pos_system"

async function setupDatabase() {
  const client = new MongoClient(MONGODB_URI)

  try {
    await client.connect()
    console.log("Connected to MongoDB")

    const db = client.db()

    // Create collections with validation
    await createCollections(db)

    // Create indexes for better performance
    await createIndexes(db)

    // Insert comprehensive sample data
    await insertSampleData(db)

    console.log("Enhanced database setup completed successfully!")
  } catch (error) {
    console.error("Error setting up database:", error)
  } finally {
    await client.close()
  }
}

async function createCollections(db) {
  const collections = [
    "users",
    "products",
    "categories",
    "customers",
    "suppliers",
    "sales",
    "purchases",
    "inventory",
    "stores",
  ]

  for (const collection of collections) {
    try {
      await db.createCollection(collection)
      console.log(`Created collection: ${collection}`)
    } catch (error) {
      if (error.code === 48) {
        console.log(`Collection ${collection} already exists`)
      } else {
        throw error
      }
    }
  }
}

async function createIndexes(db) {
  // Users indexes
  await db.collection("users").createIndex({ email: 1 }, { unique: true })

  // Products indexes
  await db.collection("products").createIndex({ sku: 1 }, { unique: true })
  await db.collection("products").createIndex({ barcode: 1 })
  await db.collection("products").createIndex({ name: "text", description: "text" })

  // Sales indexes
  await db.collection("sales").createIndex({ saleNumber: 1 }, { unique: true })
  await db.collection("sales").createIndex({ createdAt: -1 })
  await db.collection("sales").createIndex({ customerId: 1 })

  // Purchases indexes
  await db.collection("purchases").createIndex({ purchaseNumber: 1 }, { unique: true })
  await db.collection("purchases").createIndex({ createdAt: -1 })
  await db.collection("purchases").createIndex({ supplierId: 1 })

  // Customers indexes
  await db.collection("customers").createIndex({ email: 1 })
  await db.collection("customers").createIndex({ phone: 1 })

  // Suppliers indexes
  await db.collection("suppliers").createIndex({ email: 1 })
  await db.collection("suppliers").createIndex({ name: 1 })

  console.log("Created database indexes")
}

async function insertSampleData(db) {
  // Insert sample store
  const store = {
    name: "Main Store",
    address: {
      street: "123 Business St",
      city: "Business City",
      state: "BC",
      zipCode: "12345",
      country: "USA",
    },
    phone: "+1-555-0123",
    email: "store@example.com",
    currency: "USD",
    timezone: "America/New_York",
    printers: [
      {
        name: "Receipt Printer 1",
        type: "receipt",
        connection: "USB001",
        isDefault: true,
      },
    ],
    settings: {
      autoBackup: true,
      lowStockAlerts: true,
      loyaltyProgram: true,
      multiCurrency: false,
    },
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  const storeResult = await db.collection("stores").insertOne(store)
  console.log("Inserted sample store")

  // Insert sample categories
  const categories = [
    { name: "Electronics", description: "Electronic devices and accessories" },
    { name: "Computers", description: "Laptops, desktops, and computer accessories" },
    { name: "Tablets", description: "Tablets and tablet accessories" },
    { name: "Audio", description: "Headphones, speakers, and audio equipment" },
    { name: "Wearables", description: "Smartwatches and fitness trackers" },
    { name: "Accessories", description: "Phone cases, chargers, and other accessories" },
  ].map((cat) => ({
    ...cat,
    isActive: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }))

  const categoryResult = await db.collection("categories").insertMany(categories)
  console.log("Inserted sample categories")

  // Insert admin and sample users
  const bcrypt = require("bcryptjs")
  const adminPassword = await bcrypt.hash("admin123", 12)
  const managerPassword = await bcrypt.hash("manager123", 12)
  const cashierPassword = await bcrypt.hash("cashier123", 12)

  const users = [
    {
      name: "System Administrator",
      email: "admin@pos.com",
      password: adminPassword,
      role: "admin",
      storeId: storeResult.insertedId,
      permissions: [{ module: "all", actions: ["create", "read", "update", "delete"] }],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Store Manager",
      email: "manager@pos.com",
      password: managerPassword,
      role: "manager",
      storeId: storeResult.insertedId,
      permissions: [
        { module: "sales", actions: ["create", "read", "update"] },
        { module: "inventory", actions: ["create", "read", "update"] },
        { module: "customers", actions: ["create", "read", "update"] },
      ],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "John Cashier",
      email: "cashier@pos.com",
      password: cashierPassword,
      role: "cashier",
      storeId: storeResult.insertedId,
      permissions: [
        { module: "sales", actions: ["create", "read"] },
        { module: "customers", actions: ["read"] },
      ],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]

  await db.collection("users").insertMany(users)
  console.log("Inserted sample users:")
  console.log("- Admin: admin@pos.com / admin123")
  console.log("- Manager: manager@pos.com / manager123")
  console.log("- Cashier: cashier@pos.com / cashier123")

  // Insert comprehensive product catalog
  const products = [
    {
      name: "iPhone 15 Pro",
      description: "Latest iPhone with Pro features and titanium design",
      sku: "IP15P-128",
      barcode: "1234567890123",
      category: categoryResult.insertedIds[0],
      brand: "Apple",
      costPrice: 800,
      sellingPrice: 999.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 10,
      maxStockLevel: 100,
      currentStock: 25,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 25, location: "A1-B2" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Samsung Galaxy S24",
      description: "Premium Android smartphone with advanced camera",
      sku: "SGS24-256",
      barcode: "1234567890124",
      category: categoryResult.insertedIds[0],
      brand: "Samsung",
      costPrice: 700,
      sellingPrice: 899.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 15,
      maxStockLevel: 80,
      currentStock: 30,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 30, location: "A2-B1" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "MacBook Air M3",
      description: "Lightweight laptop with M3 chip and all-day battery",
      sku: "MBA3-512",
      barcode: "1234567890125",
      category: categoryResult.insertedIds[1],
      brand: "Apple",
      costPrice: 1000,
      sellingPrice: 1299.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 8,
      maxStockLevel: 50,
      currentStock: 15,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 15, location: "B1-C3" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: 'iPad Pro 12.9"',
      description: "Professional tablet with M2 chip and Liquid Retina display",
      sku: "IPP12-256",
      barcode: "1234567890126",
      category: categoryResult.insertedIds[2],
      brand: "Apple",
      costPrice: 850,
      sellingPrice: 1099.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 5,
      maxStockLevel: 30,
      currentStock: 20,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 20, location: "C1-D2" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "AirPods Pro (3rd Gen)",
      description: "Premium wireless earbuds with active noise cancellation",
      sku: "APP3-WHT",
      barcode: "1234567890127",
      category: categoryResult.insertedIds[3],
      brand: "Apple",
      costPrice: 180,
      sellingPrice: 249.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 20,
      maxStockLevel: 100,
      currentStock: 50,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 50, location: "D1-E1" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Apple Watch Series 9",
      description: "Advanced smartwatch with health monitoring",
      sku: "AWS9-45MM",
      barcode: "1234567890128",
      category: categoryResult.insertedIds[4],
      brand: "Apple",
      costPrice: 300,
      sellingPrice: 399.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 10,
      maxStockLevel: 60,
      currentStock: 35,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 35, location: "E1-F1" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "iPhone 15 Case",
      description: "Protective silicone case for iPhone 15",
      sku: "IP15-CASE-BLK",
      barcode: "1234567890129",
      category: categoryResult.insertedIds[5],
      brand: "Apple",
      costPrice: 25,
      sellingPrice: 49.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 30,
      maxStockLevel: 200,
      currentStock: 75,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 75, location: "F1-G1" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "USB-C Cable",
      description: "High-speed USB-C to USB-C cable, 2 meters",
      sku: "USBC-2M-WHT",
      barcode: "1234567890130",
      category: categoryResult.insertedIds[5],
      brand: "Generic",
      costPrice: 8,
      sellingPrice: 19.99,
      tax: 8.5,
      unit: "pcs",
      minStockLevel: 50,
      maxStockLevel: 300,
      currentStock: 150,
      reservedStock: 0,
      locations: [{ storeId: storeResult.insertedId, quantity: 150, location: "G1-H1" }],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]

  await db.collection("products").insertMany(products)
  console.log("Inserted comprehensive product catalog")

  // Insert sample customers
  const customers = [
    {
      name: "John Doe",
      email: "john.doe@example.com",
      phone: "+1234567890",
      address: {
        street: "456 Customer St",
        city: "Customer City",
        state: "CC",
        zipCode: "54321",
        country: "USA",
      },
      loyaltyPoints: 150,
      totalSpent: 2500.0,
      visitCount: 12,
      lastVisit: new Date(),
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Jane Smith",
      email: "jane.smith@example.com",
      phone: "+1234567891",
      address: {
        street: "789 Customer Ave",
        city: "Customer City",
        state: "CC",
        zipCode: "54322",
        country: "USA",
      },
      loyaltyPoints: 75,
      totalSpent: 1200.0,
      visitCount: 8,
      lastVisit: new Date(),
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Bob Johnson",
      email: "bob.johnson@example.com",
      phone: "+1234567892",
      address: {
        street: "321 Main St",
        city: "Downtown",
        state: "DT",
        zipCode: "12345",
        country: "USA",
      },
      loyaltyPoints: 200,
      totalSpent: 3500.0,
      visitCount: 15,
      lastVisit: new Date(),
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]

  await db.collection("customers").insertMany(customers)
  console.log("Inserted sample customers")

  // Insert sample suppliers
  const suppliers = [
    {
      name: "Apple Inc.",
      contactPerson: "Tim Cook",
      email: "orders@apple.com",
      phone: "+1-800-APL-CARE",
      address: {
        street: "One Apple Park Way",
        city: "Cupertino",
        state: "CA",
        zipCode: "95014",
        country: "USA",
      },
      taxNumber: "US123456789",
      paymentTerms: "Net 30",
      creditLimit: 100000,
      currentBalance: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Samsung Electronics",
      contactPerson: "Lee Jae-yong",
      email: "b2b@samsung.com",
      phone: "+82-2-2255-0114",
      address: {
        street: "129 Samsung-ro",
        city: "Seoul",
        state: "Seoul",
        zipCode: "06765",
        country: "South Korea",
      },
      taxNumber: "KR987654321",
      paymentTerms: "Net 45",
      creditLimit: 75000,
      currentBalance: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Tech Accessories Co.",
      contactPerson: "Mike Wilson",
      email: "sales@techaccessories.com",
      phone: "+1-555-TECH-ACC",
      address: {
        street: "555 Tech Drive",
        city: "Silicon Valley",
        state: "CA",
        zipCode: "94000",
        country: "USA",
      },
      taxNumber: "US555666777",
      paymentTerms: "Net 15",
      creditLimit: 25000,
      currentBalance: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]

  await db.collection("suppliers").insertMany(suppliers)
  console.log("Inserted sample suppliers")

  console.log("\n=== ENHANCED SETUP COMPLETE ===")
  console.log("Login Credentials:")
  console.log("Admin: admin@pos.com / admin123")
  console.log("Manager: manager@pos.com / manager123")
  console.log("Cashier: cashier@pos.com / cashier123")
  console.log("\nDatabase includes:")
  console.log("- 8 sample products with realistic data")
  console.log("- 6 product categories")
  console.log("- 3 sample customers")
  console.log("- 3 sample suppliers")
  console.log("- 3 user accounts with different roles")
  console.log("- 1 store configuration")
  console.log("\nSystem is ready for use!")
}

// Run the enhanced setup
setupDatabase().catch(console.error)
