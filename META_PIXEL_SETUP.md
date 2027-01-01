# Meta Pixel and Conversions API

The public storefront loads Meta Pixel only after a visitor accepts marketing cookies. Visitors can change that choice using **Privacy settings** in the footer.

The Pixel ID is configured in `src/lib/meta-pixel-config.ts`. The server sends a Conversions API `Lead` after a contact message is saved and a `Purchase` after an order request is saved. Both require marketing consent, and their browser/server copies use the same event ID for deduplication.

## Production configuration

- Set `META_PIXEL_ACCESS_TOKEN` as a server-only Vercel environment variable for Production. Do not use a `VITE_`-prefixed variable or put the token in frontend code.
- Leave `META_CAPI_TEST_EVENT_CODE` unset in Production. It is optional and intended only for controlled test events.
- The Pixel ID and access token must belong to the same Meta Pixel/data source.

## Events currently sent

- `PageView` on the initial page and client-side route changes.
- `ViewContent` on product pages.
- `Contact` on email, phone, WhatsApp, Instagram, and contact-page links.
- `AddToCart` when a product is added or its cart quantity is increased.
- `InitiateCheckout` once when a non-empty cart opens checkout.
- `Lead` after a contact form submission succeeds; the browser and server events are deduplicated.
- `Purchase` after the server saves an order request; the browser and server events use the server-validated total and are deduplicated.

`Purchase` here means an order request was accepted, not that payment or fulfillment was completed. Keep that distinction in mind when evaluating sales or optimizing campaigns.

This integration sends events to Meta; it does not create first-party visitor analytics or an admin analytics dashboard.

## Verification

1. Use a preview deployment and Meta's Test Events tools or Pixel Helper.
2. Before consent, verify that `connect.facebook.net` is not requested and no Pixel events appear.
3. Accept consent, navigate between routes, and verify one `PageView` per route plus the expected product/contact events.
4. Submit a valid contact form with consent and verify one browser `Lead` and one server `Lead` with the same event ID, deduplicated by Meta.
5. Submit an order with consent in the preview environment and verify browser/server `Purchase` events share an ID and use the same server-calculated total.
6. Decline consent and verify events stop; reopen **Privacy settings** from the footer to test changing the choice.
7. Confirm `META_CAPI_TEST_EVENT_CODE` is absent from Production after testing.
