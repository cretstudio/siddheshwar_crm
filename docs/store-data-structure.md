# Store Data Structure

## Overview
The store data structure has been updated to match the requirements for "Deelaka Mart" and includes comprehensive printer configuration and system settings.

## Data Structure

```typescript
{
  name: "Deelaka Mart",
  address: {
    street: "Abaghawelahandiya. Sippikulama",
    city: "Anuradhapura", 
    state: "North Central Province",
    zipCode: "50380",
    country: "Sri Lanka"
  },
  phone: "0782056898",
  email: "deelaka.lakpura94@gmail.com",
  currency: "LKR",
  timezone: "Asia/Colombo",
  taxNumber: "50492029",
  printers: [
    {
      name: "HPRT TP805L",
      type: "thermal", // or "receipt", "label", "kitchen"
      connection: "USB001",
      isDefault: true
    }
  ],
  settings: {
    autoBackup: true,
    lowStockAlerts: true,
    loyaltyProgram: true,
    multiCurrency: false
  },
  isActive: true,
  createdAt: "2025-06-04T07:17:31.978+00:00",
  updatedAt: "2025-06-17T07:04:19.860+00:00"
}
```

## Key Features

### 1. Address Management
- **Fixed Structure**: Address is stored as a nested object (not array) for better data consistency
- **Required Fields**: street, city, and country are required
- **Optional Fields**: state and zipCode are optional

### 2. Printer Configuration
- **Array Structure**: Printers are stored as an array to support multiple printers
- **Printer Types**: Supports "receipt", "label", "kitchen", and "thermal" types
- **Default Printer**: Only one printer can be set as default
- **Connection Details**: Stores connection information (USB, Network, etc.)

### 3. System Settings
- **Auto Backup**: Enable/disable automatic data backup
- **Low Stock Alerts**: Enable/disable inventory alerts
- **Loyalty Program**: Enable/disable customer loyalty features
- **Multi Currency**: Enable/disable multi-currency support

## API Endpoints

### GET /api/store
Retrieves the current store configuration

### POST /api/store
Updates the store configuration (requires admin/manager role)

### GET /api/store/test
Test endpoint to verify data structure

## Form Features

### Store Settings Form
- **Unified Interface**: All settings in one page
- **Printer Management**: Add, edit, remove printers
- **Real-time Validation**: Form validation with error messages
- **Auto-save**: Automatic saving of changes
- **Responsive Design**: Works on desktop and mobile

### Printer Configuration
- **Dynamic Printer List**: Add/remove printers as needed
- **Type Selection**: Choose printer type (receipt, label, kitchen, thermal)
- **Connection Settings**: Configure printer connections
- **Default Selection**: Set default printer with automatic conflict resolution

## Database Schema

The MongoDB schema ensures:
- **Data Integrity**: Required fields and validation
- **Consistency**: Pre-save middleware for printer defaults
- **Flexibility**: Optional fields for different business needs
- **Timestamps**: Automatic creation and update timestamps

## Usage

1. Navigate to `/settings/store`
2. Update store information in the "Store Information" section
3. Configure printers in the "Printer Configuration" section
4. Adjust system settings in the "System Settings" section
5. Click "Save Changes" to update all settings

## Data Validation

- Store name, phone, street, city, and country are required
- Email format is validated
- Printer names and connections are required
- Only one printer can be default
- Currency and timezone have predefined options 