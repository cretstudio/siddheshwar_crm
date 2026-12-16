// The Barcode Printing page lives at /barcodes to match the existing module
// routes (/products, /inventory, ...). This re-export keeps the /dashboard
// prefixed URL working so it is not swallowed by the coming-soon catch-all.
export { default } from "../../barcodes/page"
