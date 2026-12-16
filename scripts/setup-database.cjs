// Database setup script for MongoDB
// This script creates the initial database structure and sample data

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

    // Insert sample data
    await insertSampleData(db)

    console.log("Database setup completed successfully!")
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

  // Customers indexes
  await db.collection("customers").createIndex({ email: 1 })
  await db.collection("customers").createIndex({ phone: 1 })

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
      country: "Sri Lanka",
    },
    phone: "+94-555-0123",
    email: "store@example.com",
    currency: "LKR",
    timezone: "Asia/Colombo",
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
  ].map((cat) => ({
    ...cat,
    isActive: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }))

  const categoryResult = await db.collection("categories").insertMany(categories)
  console.log("Inserted sample categories")

  // Insert sample admin user
  const bcrypt = require("bcryptjs")
  const hashedPassword = await bcrypt.hash("admin123", 12)

  const adminUser = {
    name: "System Administrator",
    email: "admin@pos.com",
    password: hashedPassword,
    role: "admin",
    storeId: storeResult.insertedId,
    permissions: [{ module: "all", actions: ["create", "read", "update", "delete"] }],
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  await db.collection("users").insertOne(adminUser)
  console.log("Inserted admin user (email: admin@pos.com, password: admin123)")

  // Insert sample products
  const products = [
    {
      name: "iPhone 15 Pro",
      description: "Latest iPhone with Pro features",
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
      locations: [
        {
          storeId: storeResult.insertedId,
          quantity: 25,
          location: "A1-B2",
        },
      ],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "Samsung Galaxy S24",
      description: "Premium Android smartphone",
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
      locations: [
        {
          storeId: storeResult.insertedId,
          quantity: 30,
          location: "A2-B1",
        },
      ],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      name: "MacBook Air M3",
      description: "Lightweight laptop with M3 chip",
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
      locations: [
        {
          storeId: storeResult.insertedId,
          quantity: 15,
          location: "B1-C3",
        },
      ],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]

  await db.collection("products").insertMany(products)
  console.log("Inserted sample products")

  // Insert sample customers
  const customers = [
    {
      name: "John Doe",
      email: "john@example.com",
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
      email: "jane@example.com",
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
  ]

  await db.collection("customers").insertMany(customers)
  console.log("Inserted sample customers")

  console.log("\n=== SETUP COMPLETE ===")
  console.log("Admin Login:")
  console.log("Email: admin@pos.com")
  console.log("Password: admin123")
  console.log("\nDatabase is ready for use!")
}

// Run the setup
setupDatabase().catch(console.error)
