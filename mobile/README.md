# Parcel Moover Vendor app

A mobile app for vendors and their staff: orders, COD and billing, tickets and remarks, vouchers, delivery charges and staff accounts. Built with Expo and calling the existing server API.

Not included for now: bulk orders from Excel, label printing, print settings, and API keys and webhooks. Those stay on the web portal.

## Run it

1. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL`. On a phone, use your computer's network address, not `localhost`.
2. Run `npm install`, then `npx expo start`.
3. Scan the QR code with Expo Go.

## Removing it

Everything lives in this folder and nothing else in the repo depends on it. Delete `mobile/` to remove the app.
