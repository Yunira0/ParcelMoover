# Parcel Moover Sales app

A mobile app for sales staff: the vendors they own, those vendors' orders, COD settlement requests, tickets and remarks. Built with Expo on top of the vendor app (`mobile/`) and calling the existing server API, which already scopes every list to the signed-in sales rep's vendors.

## Run it

1. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL`. On a phone, use your computer's network address, not `localhost`.
2. Run `npm install`, then `npx expo start`.
3. Scan the QR code with Expo Go.

## Removing it

Everything lives in this folder and nothing else in the repo depends on it. Delete `sales-app/` to remove the app.
