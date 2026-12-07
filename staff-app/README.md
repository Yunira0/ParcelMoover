# Parcel Moover Staff app

One mobile app for Parcel Moover staff. The account's roles decide which section opens after login:

- **Hub** (`admin`, `super_admin`): scan parcels, move them through the hub, assign riders.
- **Sales** (`sales`): own vendors, their orders, COD settlement requests, tickets and remarks. Sales can also book orders for their vendors.
- **Rider** (`rider`): delivery queue, scanning, cash collected and handovers.

Accounts with more than one of these roles get "Switch to …" on the profile or More screen. Vendors use the separate vendor app in `mobile/`. The Capacitor rider APK in `rider/` is a different app.

## Layout

- `src/app/{hub,sales,rider}/`: the routes for each section.
- `src/{hub,sales,rider}/`: that section's components, theme and helpers.
- `src/lib/`: shared API client, auth, session storage and formatting.

## Run it

1. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL`. On a phone, use your computer's network address, not `localhost`.
2. Run `npm install`, then `npx expo start`.
3. Scan the QR code with Expo Go.

## Release builds

`eas.json` has two profiles, and both point at the live API (`https://portal.parcelmoover.com/api`):

- `eas build -p android --profile preview`: an installable APK for testing on phones.
- `eas build --profile production`: store builds (Android App Bundle and iOS).

Raise `version` in `app.json`, plus `android.versionCode` and `ios.buildNumber`, before each store release. `.env.local` is only for development and is never uploaded.
