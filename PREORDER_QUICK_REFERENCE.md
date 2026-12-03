# Pre-Order Customer Workflow

## Customer flow

1. An active product with zero stock shows **Add pre-order to cart**.
2. The customer can add multiple products and choose quantities in the cart (up to 20 per product).
3. Pre-order lines are clearly marked in the cart and checkout. In-stock items can be ordered alongside them.
4. Checkout creates a regular pending order. The existing team follow-up for payment and delivery remains unchanged.
5. The confirmation page and email explain that pre-order items are not in stock, are not reserved, and have no promised delivery date.

The old `/pre-order` URL now returns customers to the product page (or the collection if no product was specified). Existing records in the separate `pre_orders` table remain available in the admin **Pre-Orders** area.

## Inventory and validation

- The server derives `is_pre_order` from the canonical product stock; it does not trust a client-supplied flag.
- Zero-stock active products are accepted as pre-orders. Requests exceeding positive available stock are rejected.
- The database stock trigger skips only lines marked `is_pre_order: true`. Normal order lines continue to decrement stock, including normal items in mixed orders.
- Pre-orders do not reserve or decrement stock.

## Admin

New pre-order purchases appear in **Orders**, with a badge on each pre-order line. Editing an order preserves that marker. Historical request-based pre-orders remain in **Pre-Orders**.

## Before release

Apply [`supabase/migrations/20261123192000_skip_preorder_stock_decrement.sql`](./supabase/migrations/20261123192000_skip_preorder_stock_decrement.sql) to the target Supabase database before accepting cart-based pre-orders. Redeploy the `send-checkout-success-email` Edge Function to include the new pre-order note in customer emails.

No payment gateway or delivery-date promise is introduced; checkout follows the existing order-confirmation process.
