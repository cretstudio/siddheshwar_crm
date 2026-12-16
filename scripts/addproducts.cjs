const { MongoClient } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/pos_system";

async function addGroceryProducts() {
  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    console.log("Connected to MongoDB");

    const db = client.db();

    // Get existing store ID and create grocery categories
    const store = await db.collection("stores").findOne({ isActive: true });
    if (!store) {
      throw new Error("No active store found. Please run the setup script first.");
    }

    // Create grocery categories
    const groceryCategories = await createGroceryCategories(db);

    // Add grocery products
    await addGroceryProductsToDatabase(db, store._id, groceryCategories);

    console.log("Grocery products added successfully!");
  } catch (error) {
    console.error("Error adding grocery products:", error);
  } finally {
    await client.close();
  }
}

async function createGroceryCategories(db) {
  const categories = [
    { name: "Fruits & Vegetables", description: "Fresh fruits and vegetables" },
    { name: "Dairy & Eggs", description: "Milk, cheese, yogurt, and eggs" },
    { name: "Meat & Seafood", description: "Fresh meat, poultry, and seafood" },
    { name: "Bakery", description: "Bread, pastries, and baked goods" },
    { name: "Pantry Staples", description: "Rice, pasta, flour, and cooking essentials" },
    { name: "Snacks & Confectionery", description: "Chips, cookies, chocolates, and sweets" },
    { name: "Beverages", description: "Soft drinks, juices, tea, and coffee" },
    { name: "Frozen Foods", description: "Frozen vegetables, meals, and ice cream" },
    { name: "Personal Care", description: "Soap, shampoo, and hygiene products" },
    { name: "Household Items", description: "Cleaning supplies and household essentials" }
  ].map((cat) => ({
    ...cat,
    isActive: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));

  const existingCategories = await db.collection("categories").find({ name: { $in: categories.map(c => c.name) } }).toArray();
  const existingCategoryNames = existingCategories.map(c => c.name);

  const newCategories = categories.filter(c => !existingCategoryNames.includes(c.name));

  if (newCategories.length > 0) {
    const categoryResult = await db.collection("categories").insertMany(newCategories);
    console.log(`Inserted ${newCategories.length} new grocery categories`);
  }

  // Get all grocery categories (existing + new)
  const allGroceryCategories = await db.collection("categories").find({
    name: { $in: categories.map(c => c.name) }
  }).toArray();

  return allGroceryCategories.reduce((acc, cat) => {
    acc[cat.name] = cat._id;
    return acc;
  }, {});
}

async function addGroceryProductsToDatabase(db, storeId, categories) {
  const exchangeRate = 300; // 1 USD = 300 LKR (adjust as needed)

  const groceryProducts = [
    // Fruits & Vegetables
    { name: "Bananas", description: "Fresh yellow bananas", brand: "Local Farm", costPrice: 0.30 * exchangeRate, sellingPrice: 0.50 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 50, maxStock: 200, currentStock: 120 },
    { name: "Apples - Red Delicious", description: "Crisp red apples", brand: "Orchard Fresh", costPrice: 0.80 * exchangeRate, sellingPrice: 1.20 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 40, maxStock: 150, currentStock: 85 },
    { name: "Oranges - Navel", description: "Sweet navel oranges", brand: "Citrus Grove", costPrice: 0.60 * exchangeRate, sellingPrice: 1.00 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 30, maxStock: 120, currentStock: 75 },
    { name: "Carrots", description: "Fresh orange carrots", brand: "Garden Fresh", costPrice: 0.40 * exchangeRate, sellingPrice: 0.80 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 25, maxStock: 100, currentStock: 60 },
    { name: "Potatoes - Russet", description: "Large russet potatoes", brand: "Farm Direct", costPrice: 0.35 * exchangeRate, sellingPrice: 0.75 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 50, maxStock: 200, currentStock: 150 },
    { name: "Onions - Yellow", description: "Yellow cooking onions", brand: "Local Farm", costPrice: 0.45 * exchangeRate, sellingPrice: 0.85 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 30, maxStock: 100, currentStock: 70 },
    { name: "Tomatoes - Roma", description: "Fresh roma tomatoes", brand: "Greenhouse", costPrice: 1.20 * exchangeRate, sellingPrice: 2.00 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 20, maxStock: 80, currentStock: 45 },
    { name: "Lettuce - Iceberg", description: "Crisp iceberg lettuce", brand: "Green Fields", costPrice: 0.80 * exchangeRate, sellingPrice: 1.50 * exchangeRate, category: "Fruits & Vegetables", unit: "head", minStock: 15, maxStock: 60, currentStock: 35 },
    { name: "Broccoli", description: "Fresh green broccoli", brand: "Green Valley", costPrice: 1.00 * exchangeRate, sellingPrice: 1.80 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 15, maxStock: 50, currentStock: 25 },
    { name: "Bell Peppers - Mixed", description: "Colorful bell peppers", brand: "Rainbow Farms", costPrice: 1.50 * exchangeRate, sellingPrice: 2.50 * exchangeRate, category: "Fruits & Vegetables", unit: "lb", minStock: 20, maxStock: 60, currentStock: 40 },

    // Dairy & Eggs
    { name: "Milk - Whole Gallon", description: "Fresh whole milk", brand: "Dairy Fresh", costPrice: 2.50 * exchangeRate, sellingPrice: 3.99 * exchangeRate, category: "Dairy & Eggs", unit: "gallon", minStock: 20, maxStock: 100, currentStock: 65 },
    { name: "Eggs - Grade A Large", description: "Fresh grade A large eggs", brand: "Farm Fresh", costPrice: 1.80 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Dairy & Eggs", unit: "dozen", minStock: 30, maxStock: 120, currentStock: 80 },
    { name: "Butter - Unsalted", description: "Creamy unsalted butter", brand: "Creamery", costPrice: 3.00 * exchangeRate, sellingPrice: 4.50 * exchangeRate, category: "Dairy & Eggs", unit: "lb", minStock: 15, maxStock: 50, currentStock: 30 },
    { name: "Cheese - Cheddar Block", description: "Sharp cheddar cheese", brand: "Aged Dairy", costPrice: 4.00 * exchangeRate, sellingPrice: 6.99 * exchangeRate, category: "Dairy & Eggs", unit: "lb", minStock: 10, maxStock: 40, currentStock: 25 },
    { name: "Yogurt - Greek Plain", description: "Thick Greek yogurt", brand: "Mediterranean", costPrice: 3.50 * exchangeRate, sellingPrice: 5.99 * exchangeRate, category: "Dairy & Eggs", unit: "32oz", minStock: 12, maxStock: 48, currentStock: 28 },
    { name: "Cream Cheese", description: "Smooth cream cheese", brand: "Dairy Delight", costPrice: 1.50 * exchangeRate, sellingPrice: 2.49 * exchangeRate, category: "Dairy & Eggs", unit: "8oz", minStock: 20, maxStock: 60, currentStock: 42 },
    { name: "Sour Cream", description: "Rich sour cream", brand: "Farm Style", costPrice: 1.20 * exchangeRate, sellingPrice: 1.99 * exchangeRate, category: "Dairy & Eggs", unit: "16oz", minStock: 15, maxStock: 45, currentStock: 32 },

    // Meat & Seafood
    { name: "Ground Beef - 80/20", description: "Fresh ground beef", brand: "Butcher's Choice", costPrice: 4.50 * exchangeRate, sellingPrice: 6.99 * exchangeRate, category: "Meat & Seafood", unit: "lb", minStock: 20, maxStock: 80, currentStock: 45 },
    { name: "Chicken Breast - Boneless", description: "Fresh chicken breast", brand: "Farm Raised", costPrice: 3.00 * exchangeRate, sellingPrice: 5.49 * exchangeRate, category: "Meat & Seafood", unit: "lb", minStock: 15, maxStock: 60, currentStock: 38 },
    { name: "Salmon Fillet", description: "Fresh Atlantic salmon", brand: "Ocean Fresh", costPrice: 8.00 * exchangeRate, sellingPrice: 12.99 * exchangeRate, category: "Meat & Seafood", unit: "lb", minStock: 10, maxStock: 30, currentStock: 18 },
    { name: "Pork Chops", description: "Bone-in pork chops", brand: "Premium Cuts", costPrice: 3.50 * exchangeRate, sellingPrice: 5.99 * exchangeRate, category: "Meat & Seafood", unit: "lb", minStock: 12, maxStock: 40, currentStock: 25 },
    { name: "Shrimp - Large", description: "Fresh large shrimp", brand: "Coastal Catch", costPrice: 6.00 * exchangeRate, sellingPrice: 9.99 * exchangeRate, category: "Meat & Seafood", unit: "lb", minStock: 8, maxStock: 25, currentStock: 15 },

    // Bakery
    { name: "White Bread - Sliced", description: "Soft white sandwich bread", brand: "Bakery Fresh", costPrice: 1.00 * exchangeRate, sellingPrice: 1.99 * exchangeRate, category: "Bakery", unit: "loaf", minStock: 25, maxStock: 100, currentStock: 65 },
    { name: "Whole Wheat Bread", description: "Healthy whole wheat bread", brand: "Grain Goodness", costPrice: 1.50 * exchangeRate, sellingPrice: 2.49 * exchangeRate, category: "Bakery", unit: "loaf", minStock: 20, maxStock: 80, currentStock: 45 },
    { name: "Bagels - Plain", description: "Fresh plain bagels", brand: "Morning Bakery", costPrice: 2.00 * exchangeRate, sellingPrice: 3.99 * exchangeRate, category: "Bakery", unit: "6-pack", minStock: 15, maxStock: 50, currentStock: 30 },
    { name: "Croissants", description: "Buttery croissants", brand: "French Bakery", costPrice: 3.00 * exchangeRate, sellingPrice: 4.99 * exchangeRate, category: "Bakery", unit: "4-pack", minStock: 10, maxStock: 40, currentStock: 22 },
    { name: "Dinner Rolls", description: "Soft dinner rolls", brand: "Home Style", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Bakery", unit: "8-pack", minStock: 12, maxStock: 48, currentStock: 28 },

    // Pantry Staples
    { name: "Rice - Long Grain", description: "Premium long grain white rice", brand: "Grain Master", costPrice: 3.00 * exchangeRate, sellingPrice: 4.99 * exchangeRate, category: "Pantry Staples", unit: "5lb", minStock: 20, maxStock: 100, currentStock: 65 },
    { name: "Pasta - Spaghetti", description: "Classic spaghetti pasta", brand: "Italian Style", costPrice: 0.80 * exchangeRate, sellingPrice: 1.49 * exchangeRate, category: "Pantry Staples", unit: "1lb", minStock: 30, maxStock: 120, currentStock: 85 },
    { name: "Flour - All Purpose", description: "Versatile all-purpose flour", brand: "Baker's Best", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Pantry Staples", unit: "5lb", minStock: 15, maxStock: 60, currentStock: 40 },
    { name: "Sugar - Granulated", description: "Pure white granulated sugar", brand: "Sweet Crystal", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Pantry Staples", unit: "4lb", minStock: 18, maxStock: 72, currentStock: 50 },
    { name: "Olive Oil - Extra Virgin", description: "Premium extra virgin olive oil", brand: "Mediterranean Gold", costPrice: 4.00 * exchangeRate, sellingPrice: 6.99 * exchangeRate, category: "Pantry Staples", unit: "500ml", minStock: 12, maxStock: 48, currentStock: 28 },
    { name: "Salt - Table Salt", description: "Iodized table salt", brand: "Pure Salt", costPrice: 0.50 * exchangeRate, sellingPrice: 0.99 * exchangeRate, category: "Pantry Staples", unit: "26oz", minStock: 25, maxStock: 100, currentStock: 70 },
    { name: "Black Pepper - Ground", description: "Freshly ground black pepper", brand: "Spice World", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Pantry Staples", unit: "3oz", minStock: 15, maxStock: 50, currentStock: 32 },
    { name: "Canned Tomatoes - Diced", description: "Diced tomatoes in juice", brand: "Garden Valley", costPrice: 0.80 * exchangeRate, sellingPrice: 1.49 * exchangeRate, category: "Pantry Staples", unit: "14.5oz", minStock: 40, maxStock: 160, currentStock: 95 },
    { name: "Chicken Broth", description: "Low sodium chicken broth", brand: "Kitchen Basics", costPrice: 1.00 * exchangeRate, sellingPrice: 1.99 * exchangeRate, category: "Pantry Staples", unit: "32oz", minStock: 20, maxStock: 80, currentStock: 55 },
    { name: "Peanut Butter", description: "Creamy peanut butter", brand: "Nutty Spread", costPrice: 2.50 * exchangeRate, sellingPrice: 3.99 * exchangeRate, category: "Pantry Staples", unit: "18oz", minStock: 15, maxStock: 60, currentStock: 38 },

    // Snacks & Confectionery
    { name: "Potato Chips - Original", description: "Crispy potato chips", brand: "Crunchy Delight", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Snacks & Confectionery", unit: "bag", minStock: 30, maxStock: 120, currentStock: 78 },
    { name: "Chocolate Bars - Milk", description: "Creamy milk chocolate", brand: "Sweet Treats", costPrice: 1.00 * exchangeRate, sellingPrice: 1.99 * exchangeRate, category: "Snacks & Confectionery", unit: "bar", minStock: 50, maxStock: 200, currentStock: 125 },
    { name: "Cookies - Chocolate Chip", description: "Homestyle chocolate chip cookies", brand: "Cookie Jar", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Snacks & Confectionery", unit: "pack", minStock: 20, maxStock: 80, currentStock: 55 },
    { name: "Pretzels - Salted", description: "Crunchy salted pretzels", brand: "Twist & Crunch", costPrice: 1.20 * exchangeRate, sellingPrice: 2.29 * exchangeRate, category: "Snacks & Confectionery", unit: "bag", minStock: 25, maxStock: 100, currentStock: 68 },
    { name: "Nuts - Mixed", description: "Roasted mixed nuts", brand: "Nutty Goodness", costPrice: 3.50 * exchangeRate, sellingPrice: 5.99 * exchangeRate, category: "Snacks & Confectionery", unit: "can", minStock: 15, maxStock: 60, currentStock: 35 },
    { name: "Crackers - Saltine", description: "Crispy saltine crackers", brand: "Cracker Barrel", costPrice: 1.00 * exchangeRate, sellingPrice: 1.79 * exchangeRate, category: "Snacks & Confectionery", unit: "box", minStock: 30, maxStock: 120, currentStock: 82 },
    { name: "Popcorn - Microwave", description: "Butter flavored microwave popcorn", brand: "Pop Perfect", costPrice: 2.50 * exchangeRate, sellingPrice: 3.99 * exchangeRate, category: "Snacks & Confectionery", unit: "3-pack", minStock: 20, maxStock: 80, currentStock: 48 },

    // Beverages
    { name: "Coca Cola - 12 Pack", description: "Classic Coca Cola cans", brand: "Coca Cola", costPrice: 3.50 * exchangeRate, sellingPrice: 5.99 * exchangeRate, category: "Beverages", unit: "12-pack", minStock: 25, maxStock: 100, currentStock: 65 },
    { name: "Orange Juice", description: "100% pure orange juice", brand: "Citrus Fresh", costPrice: 2.50 * exchangeRate, sellingPrice: 3.99 * exchangeRate, category: "Beverages", unit: "64oz", minStock: 20, maxStock: 80, currentStock: 52 },
    { name: "Water - Bottled", description: "Purified bottled water", brand: "Pure Springs", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Beverages", unit: "24-pack", minStock: 30, maxStock: 120, currentStock: 85 },
    { name: "Coffee - Ground", description: "Medium roast ground coffee", brand: "Morning Brew", costPrice: 4.00 * exchangeRate, sellingPrice: 6.99 * exchangeRate, category: "Beverages", unit: "12oz", minStock: 15, maxStock: 60, currentStock: 38 },
    { name: "Tea Bags - Black", description: "Premium black tea bags", brand: "Tea Garden", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Beverages", unit: "100-count", minStock: 12, maxStock: 48, currentStock: 28 },
    { name: "Energy Drink", description: "Caffeine energy drink", brand: "Power Boost", costPrice: 1.20 * exchangeRate, sellingPrice: 2.49 * exchangeRate, category: "Beverages", unit: "can", minStock: 40, maxStock: 160, currentStock: 95 },
    { name: "Sports Drink - Blue", description: "Electrolyte sports drink", brand: "Hydrate Pro", costPrice: 0.80 * exchangeRate, sellingPrice: 1.49 * exchangeRate, category: "Beverages", unit: "bottle", minStock: 35, maxStock: 140, currentStock: 88 },

    // Frozen Foods
    { name: "Frozen Pizza - Pepperoni", description: "Classic pepperoni pizza", brand: "Frozen Feast", costPrice: 3.00 * exchangeRate, sellingPrice: 4.99 * exchangeRate, category: "Frozen Foods", unit: "pizza", minStock: 20, maxStock: 80, currentStock: 45 },
    { name: "Ice Cream - Vanilla", description: "Creamy vanilla ice cream", brand: "Frozen Delight", costPrice: 2.50 * exchangeRate, sellingPrice: 4.49 * exchangeRate, category: "Frozen Foods", unit: "half-gallon", minStock: 15, maxStock: 60, currentStock: 35 },
    { name: "Frozen Vegetables - Mixed", description: "Mixed frozen vegetables", brand: "Garden Freeze", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Frozen Foods", unit: "bag", minStock: 25, maxStock: 100, currentStock: 68 },
    { name: "Frozen Chicken Nuggets", description: "Breaded chicken nuggets", brand: "Crispy Bites", costPrice: 3.50 * exchangeRate, sellingPrice: 5.99 * exchangeRate, category: "Frozen Foods", unit: "bag", minStock: 18, maxStock: 72, currentStock: 42 },
    { name: "Frozen Waffles", description: "Homestyle frozen waffles", brand: "Morning Stack", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Frozen Foods", unit: "box", minStock: 20, maxStock: 80, currentStock: 55 },
    { name: "Frozen Berries - Mixed", description: "Mixed frozen berries", brand: "Berry Freeze", costPrice: 2.50 * exchangeRate, sellingPrice: 4.29 * exchangeRate, category: "Frozen Foods", unit: "bag", minStock: 15, maxStock: 60, currentStock: 32 },

    // Personal Care
    { name: "Shampoo - Regular", description: "Daily use shampoo", brand: "Clean Hair", costPrice: 2.50 * exchangeRate, sellingPrice: 4.99 * exchangeRate, category: "Personal Care", unit: "bottle", minStock: 20, maxStock: 80, currentStock: 48 },
    { name: "Soap - Bar", description: "Moisturizing bar soap", brand: "Soft Skin", costPrice: 1.00 * exchangeRate, sellingPrice: 1.99 * exchangeRate, category: "Personal Care", unit: "bar", minStock: 30, maxStock: 120, currentStock: 78 },
    { name: "Toothpaste", description: "Fluoride toothpaste", brand: "Bright Smile", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Personal Care", unit: "tube", minStock: 25, maxStock: 100, currentStock: 65 },
    { name: "Deodorant", description: "24-hour protection deodorant", brand: "Fresh Guard", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Personal Care", unit: "stick", minStock: 20, maxStock: 80, currentStock: 52 },
    { name: "Tissues - Facial", description: "Soft facial tissues", brand: "Gentle Touch", costPrice: 1.20 * exchangeRate, sellingPrice: 2.49 * exchangeRate, category: "Personal Care", unit: "box", minStock: 30, maxStock: 120, currentStock: 85 },
    { name: "Razors - Disposable", description: "3-blade disposable razors", brand: "Sharp Edge", costPrice: 3.00 * exchangeRate, sellingPrice: 5.99 * exchangeRate, category: "Personal Care", unit: "pack", minStock: 15, maxStock: 60, currentStock: 38 },

    // Household Items
    { name: "Laundry Detergent", description: "Concentrated laundry detergent", brand: "Clean Wash", costPrice: 4.00 * exchangeRate, sellingPrice: 6.99 * exchangeRate, category: "Household Items", unit: "bottle", minStock: 15, maxStock: 60, currentStock: 35 },
    { name: "Dish Soap", description: "Grease-cutting dish soap", brand: "Sparkle Clean", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Household Items", unit: "bottle", minStock: 25, maxStock: 100, currentStock: 68 },
    { name: "Paper Towels", description: "Absorbent paper towels", brand: "Quick Clean", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Household Items", unit: "roll", minStock: 30, maxStock: 120, currentStock: 82 },
    { name: "Toilet Paper", description: "Soft toilet paper", brand: "Comfort Plus", costPrice: 3.50 * exchangeRate, sellingPrice: 5.99 * exchangeRate, category: "Household Items", unit: "12-pack", minStock: 20, maxStock: 80, currentStock: 55 },
    { name: "Trash Bags", description: "Heavy-duty trash bags", brand: "Strong Hold", costPrice: 2.50 * exchangeRate, sellingPrice: 4.29 * exchangeRate, category: "Household Items", unit: "box", minStock: 18, maxStock: 72, currentStock: 45 },
    { name: "All-Purpose Cleaner", description: "Multi-surface cleaner", brand: "Shine Bright", costPrice: 1.80 * exchangeRate, sellingPrice: 3.29 * exchangeRate, category: "Household Items", unit: "spray", minStock: 22, maxStock: 88, currentStock: 58 },
    { name: "Aluminum Foil", description: "Heavy-duty aluminum foil", brand: "Wrap Master", costPrice: 2.00 * exchangeRate, sellingPrice: 3.79 * exchangeRate, category: "Household Items", unit: "roll", minStock: 20, maxStock: 80, currentStock: 48 },
    { name: "Plastic Wrap", description: "Cling plastic wrap", brand: "Seal Fresh", costPrice: 1.50 * exchangeRate, sellingPrice: 2.99 * exchangeRate, category: "Household Items", unit: "roll", minStock: 25, maxStock: 100, currentStock: 72 },

    // Additional products to reach 100
    { name: "Cereal - Corn Flakes", description: "Crispy corn flakes cereal", brand: "Morning Crunch", costPrice: 2.50 * exchangeRate, sellingPrice: 4.49 * exchangeRate, category: "Pantry Staples", unit: "box", minStock: 20, maxStock: 80, currentStock: 55 },
    { name: "Jam - Strawberry", description: "Sweet strawberry jam", brand: "Berry Best", costPrice: 1.80 * exchangeRate, sellingPrice: 3.29 * exchangeRate, category: "Pantry Staples", unit: "jar", minStock: 15, maxStock: 60, currentStock: 38 },
    { name: "Honey", description: "Pure natural honey", brand: "Golden Hive", costPrice: 3.00 * exchangeRate, sellingPrice: 5.49 * exchangeRate, category: "Pantry Staples", unit: "bottle", minStock: 12, maxStock: 48, currentStock: 28 },
    { name: "Mayonnaise", description: "Creamy mayonnaise", brand: "Smooth Spread", costPrice: 2.00 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Pantry Staples", unit: "jar", minStock: 18, maxStock: 72, currentStock: 45 },
    { name: "Ketchup", description: "Tomato ketchup", brand: "Red Gold", costPrice: 1.50 * exchangeRate, sellingPrice: 2.79 * exchangeRate, category: "Pantry Staples", unit: "bottle", minStock: 25, maxStock: 100, currentStock: 68 },
    { name: "Mustard - Yellow", description: "Classic yellow mustard", brand: "Tangy Twist", costPrice: 1.00 * exchangeRate, sellingPrice: 1.99 * exchangeRate, category: "Pantry Staples", unit: "bottle", minStock: 20, maxStock: 80, currentStock: 52 },
    { name: "Vinegar - White", description: "Distilled white vinegar", brand: "Pure Clean", costPrice: 1.20 * exchangeRate, sellingPrice: 2.29 * exchangeRate, category: "Pantry Staples", unit: "bottle", minStock: 15, maxStock: 60, currentStock: 35 },
    { name: "Baking Soda", description: "Pure baking soda", brand: "Rise Up", costPrice: 0.80 * exchangeRate, sellingPrice: 1.49 * exchangeRate, category: "Pantry Staples", unit: "box", minStock: 30, maxStock: 120, currentStock: 85 },
    { name: "Vanilla Extract", description: "Pure vanilla extract", brand: "Flavor Pure", costPrice: 2.50 * exchangeRate, sellingPrice: 4.99 * exchangeRate, category: "Pantry Staples", unit: "bottle", minStock: 10, maxStock: 40, currentStock: 22 },
    { name: "Cinnamon - Ground", description: "Ground cinnamon spice", brand: "Spice Garden", costPrice: 1.80 * exchangeRate, sellingPrice: 3.49 * exchangeRate, category: "Pantry Staples", unit: "jar", minStock: 12, maxStock: 48, currentStock: 28 }
  ];

  // Convert products to database format
  const productsToInsert = groceryProducts.map((product, index) => {
    const sku = `GR${String(index + 1).padStart(3, '0')}`;
    const barcode = `7${String(Math.floor(Math.random() * 1000000000000)).padStart(12, '0')}`;

    return {
      name: product.name,
      description: product.description,
      sku: sku,
      barcode: barcode,
      category: categories[product.category],
      brand: product.brand,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      tax: 8.5,
      unit: product.unit,
      minStockLevel: product.minStock,
      maxStockLevel: product.maxStock,
      currentStock: product.currentStock,
      reservedStock: 0,
      locations: [
        {
          storeId: storeId,
          quantity: product.currentStock,
          location: `R${Math.floor(index / 10) + 1}-S${(index % 10) + 1}`,
        },
      ],
      isActive: true,
      trackInventory: true,
      allowBackorder: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });

  // Check for existing products to avoid duplicates
  const existingProducts = await db.collection("products").find({
    name: { $in: productsToInsert.map(p => p.name) }
  }).toArray();

  const existingProductNames = existingProducts.map(p => p.name);
  const newProducts = productsToInsert.filter(p => !existingProductNames.includes(p.name));

  if (newProducts.length > 0) {
    await db.collection("products").insertMany(newProducts);
    console.log(`Successfully added ${newProducts.length} grocery products to the database`);
  } else {
    console.log("All products already exist in the database");
  }

  if (existingProductNames.length > 0) {
    console.log(`Skipped ${existingProductNames.length} products that already exist`);
  }
}

// Run the script
addGroceryProducts().catch(console.error);
