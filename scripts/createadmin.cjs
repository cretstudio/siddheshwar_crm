const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/pos_system";

async function addAdminUser() {
  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    console.log("Connected to MongoDB");

    const db = client.db();

    // Hash the password
    const hashedPassword = await bcrypt.hash("admin1234", 12);

    // Insert sample admin user
    const adminUser = {
      name: "New System Administrator",
      email: "admin@gmail.com",
      password: hashedPassword,
      role: "admin",
      permissions: [{ module: "all", actions: ["create", "read", "update", "delete"] }],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.collection("users").insertOne(adminUser);
    console.log("Inserted new admin user (email: newadmin@pos.com, password: newadmin123)");

    console.log("\n=== ADMIN ACCOUNT CREATION COMPLETE ===");
    console.log("New Admin Login:");
    console.log("Email: newadmin@pos.com");
    console.log("Password: newadmin123");
  } catch (error) {
    console.error("Error adding admin user:", error);
  } finally {
    await client.close();
  }
}

// Run the function to add a new admin
addAdminUser().catch(console.error);
