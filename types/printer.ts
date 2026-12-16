export interface Printer {
  name: string
  type: "receipt" | "label" | "kitchen" | "thermal"
  connection: string
  isDefault: boolean
} 