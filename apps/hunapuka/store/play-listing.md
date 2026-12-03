# HunaPuka on Google Play

Everything to paste into Play Console, and the release steps. Graphics are in this
folder (regenerate with `node scripts/make-app-assets.js`).

## App details

| Field | Value |
|---|---|
| App name | HunaPuka: Home Inventory |
| Package | com.xentranet.hunapuka |
| Default language | English (United States) |
| App or game | App |
| Free or paid | Free |
| Category | House & Home |
| Contact email | hunapuka@xentranet.com |
| Website | https://hunapuka.com |
| Privacy policy | https://hunapuka.com/privacy |
| Account deletion URL | https://hunapuka.com/delete-account |

## Store listing

**Short description** (76/80)

> Know what you own and where it is. Works offline. Photos stay in your Drive.

**Full description**

> HunaPuka is a private inventory of everything you own: what it is, which box it’s in, and where that box lives. Find anything in seconds, and know what you have when it matters.
>
> PLACES INSIDE PLACES
> Rooms, shelves, boxes and bags, as deep as you like. Move things to where they really are.
>
> WORKS OFFLINE
> Sort the garage, the attic or a storage unit with no signal. Everything you add is saved on your phone and syncs when you’re back online.
>
> SNAP NOW, SORT LATER
> Photograph a shelf full of things in seconds. HunaPuka can suggest a name for each photo.
>
> YOUR PHOTOS, YOUR DRIVE
> Photos are saved in your own Google Drive, not on our servers.
>
> QR LABELS
> Print labels, stick one on each box, and scan it to see what’s inside without opening it.
>
> INSURANCE LIST
> Record values, serial numbers and warranties, then print a list with photos and a total, or export a spreadsheet.
>
> SHARE WITH FAMILY
> Give the people you live with a read-only view, so nobody has to ask where the drill went.
>
> Free, with no ads. Sign in with your Google account.

**Graphics**

| Asset | File | Rule |
|---|---|---|
| App icon | `play-icon-512.png` | 512×512 PNG |
| Feature graphic | `feature-graphic-1024x500.png` | 1024×500, no transparency |
| Phone screenshots | to take (see below) | 2–8, sides 320–3840 px, at most 2:1 |

Screenshots are public: take them from a demo inventory, not your own. A Pixel screenshot
(1080×2404) is taller than 2:1, so crop it to 1080×2160.

## App content (Policy → App content)

- **Privacy policy:** https://hunapuka.com/privacy
- **Ads:** No, the app has no ads.
- **App access:** Some functionality is restricted. Instructions: "Sign in with any Google account. No invitation or payment is needed; a new account starts with an empty inventory."
- **Content rating:** category *Utility, Productivity, Communication, or Other*. No violence, sexual content, profanity, drugs, gambling or user-to-user chat. Users can share their inventory, read-only, with people they invite by email. No digital purchases in the app.
- **Target audience:** 18 and over (keeps the app out of the Families program).
- **News app:** No. **Government app:** No. **Financial features:** None. **Health:** None.
- **Data safety** (below).

## Data safety

Collected means it leaves the phone to HunaPuka's servers (Firebase) or Google services
working for HunaPuka. Nothing is shared with third parties (service providers don't count,
and sharing with people the user chooses is the user's own action).

| Data type | Collected | Shared | Required? | Purposes | Notes |
|---|---|---|---|---|---|
| Personal info → Name | Yes | No | Required | App functionality, Account management | From Google sign-in; editable |
| Personal info → Email address | Yes | No | Required | App functionality, Account management | Sign-in, and sharing by email |
| Personal info → User IDs | Yes | No | Required | App functionality, Account management | Firebase account ID |
| Photos and videos → Photos | Yes | No | Optional | App functionality | Profile picture (optional); copies sent to Google Cloud Vision for name suggestions are processed ephemerally. Item photos go to the user's own Drive |
| App activity → Other user-generated content | Yes | No | Required | App functionality | The inventory: item names, notes, values, serial numbers |

- **Encrypted in transit:** Yes
- **Users can request deletion:** Yes, in the app (Settings → Delete Account), at https://hunapuka.com/delete-account, or by email
- Not collected: location, financial info, contacts, messages, audio, health, web history, device IDs, crash logs, analytics

## Release steps

1. **Upload key** (once, kept forever). Create it yourself so only you know the password:
   ```
   keytool -genkeypair -v -keystore %USERPROFILE%\.android\hunapuka-upload.jks -alias hunapuka-upload -keyalg RSA -keysize 2048 -validity 10000
   ```
   Copy `android/keystore.properties.example` to `android/keystore.properties` and fill it in.
   Back up the `.jks` file and the passwords.
2. **Build:** `npm run android:bundle` → `android/app/build/outputs/bundle/release/app-release.aab`.
3. **Firebase:** add the upload key's SHA-1 and SHA-256 to the Android app (Google sign-in
   needs every key that signs the app):
   `keytool -printcert -jarfile android/app/build/outputs/bundle/release/app-release.aab`, then
   `firebase apps:android:sha:create 1:188446510838:android:0273430bd02791130fe6d7 <SHA>`.
4. **Play Console → Create app** with the details above, and complete App content and Store listing.
5. **Testing → Internal testing:** create a release, upload the `.aab`, and accept Play App Signing.
   Add yourself as a tester and install from the opt-in link.
6. **Play App Signing key:** Play re-signs the app with its own key. Copy its SHA-1 and SHA-256 from
   *Test and release → App integrity → App signing* and add both to Firebase as in step 3.
   Until then Google sign-in fails in builds installed from Play.
   Its certificate is Google's (CN=Android, O=Google Inc.). To be sure you copied the right one, check the
   copy Play installed on a phone (USB debugging on):
   ```
   adb pull $(adb shell pm path com.xentranet.hunapuka | head -1 | sed s/package://) base.apk
   apksigner verify --print-certs base.apk
   ```
   For HunaPuka it is SHA-1 61:B6:22:7D:56:85:83:60:0B:D6:78:F3:4E:E3:7F:AE:CF:37:D1:14.
7. **Closed testing:** personal developer accounts created after 13 Nov 2023 need a closed test with
   at least 12 testers opted in for 14 days in a row before applying for production.
8. **Production:** apply for production access, then create a production release.

For each update: raise `versionCode` in `android/app/build.gradle`, then repeat step 2 and upload.
