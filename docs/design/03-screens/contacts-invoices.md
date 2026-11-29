# Customers, vendors, invoices and payments

Routes: `/business/customers`, `/business/vendors`, `/business/invoices`, `/business/invoices/new`, `/business/invoices/:id`, `/business/payments`.

Contacts are company-scoped with country tax ID status. Invoice draft contains customer, lines, quantities, currency, taxes, due date and notes. Issue is a server transaction with gap-free sequence where required and immutable snapshot. Issued invoices cannot be edited/deleted; void/credit note is the correction path. Payment records actual receipt, partial allocations, method and receipt.

States: loading skeleton; empty with setup dependency; error retains draft and version; offline blocks issue/send/pay and permits read-only cached detail; no-permission is role-specific; long descriptions wrap in UI/PDF; RTL/LTR invoice preview mirrors while tax IDs/amounts remain LTR-isolated; light/dark UI but print output theme-independent; 360/412 use stacked invoice sections and responsive line editor.