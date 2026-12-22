# macOS release signing

A Mac app downloaded from the internet opens without a warning only if it is
signed with an Apple **Developer ID** certificate and **notarized** (checked by
Apple's notary service). The release workflow can do both; it needs the
release owner's Apple Developer account, set up once as described below.
Until then, releases are signed with the project's own self-signed
certificate.

## Today: the Demesne self-signed certificate

Releases are signed with a free, self-signed code-signing certificate,
"Demesne Self-Signed" (SHA-1 `020E1109E186C10661280EBBC743A4ACDF5AEE1B`,
valid to 2046). It is kept as two repository secrets, `MAC_SIGN_P12` (the
base64 PKCS#12 with its private key) and `MAC_SIGN_P12_PASSWORD`, and a copy is
in the release owner's login keychain. The release workflow imports it into a
temporary keychain, `scripts/sign-backends.ts` signs the backends and the app
with it (`DEMESNE_SIGN_IDENTITY`, `DEMESNE_SIGN_KEYCHAIN`), and the workflow
refuses to ship an app whose designated requirement doesn't name its root.

**Why:** ad hoc signing (`codesign --sign -`) gives an app no identity but its
own hash, so macOS treats every release as a new app and drops the permissions
given to the last one (Screen Recording, Accessibility). With the certificate
the requirement is `identifier "com.demesne.desktop" and certificate root = H"020e…"`,
the same for every release, so permissions survive updates.

It is not trusted by Gatekeeper, so someone who downloads the app sees "Apple
could not verify Demesne is free of malware" and has to open it from System
Settings › Privacy & Security › Open Anyway. The installer script and the
in-app updater remove the quarantine flag, so they don't hit the warning.
Local builds stay ad hoc unless `DEMESNE_SIGN_IDENTITY` is set.

## Developer ID and notarization (ready, waiting on an Apple account)

When the secrets below exist, the release workflow:

1. Imports the Developer ID Application certificate into a temporary keychain
   and sets `DEMESNE_SIGN_HARDENED=1`.
2. `scripts/build-desktop.ts` signs every program, library and bundle inside
   `Demesne.app` from the inside out (`signingOrder` in
   `scripts/sign-backends.ts`), each with the **hardened runtime** and a secure
   timestamp, then the app. The Bun backends get
   `apps/desktop/entitlements/backend.plist` (Bun's list for a JIT runtime);
   the app and its Electron helpers get `apps/desktop/entitlements/app.plist`.
3. Checks the signer is "Developer ID Application" (and the team is
   `APPLE_TEAM_ID`, if set) and the runtime flag is on.
4. Zips the app, sends it to Apple with `xcrun notarytool submit --wait`, and
   stops the release (printing Apple's log) unless the answer is `Accepted`.
5. Staples the ticket to the app, checks it with `stapler validate` and
   `spctl --assess`, then makes the release zip from the stapled app.

It fails closed: a Developer ID certificate without the notary key stops the
release instead of shipping an app Gatekeeper refuses. With no Developer ID
secret, the self-signed path above runs unchanged.

### What the release owner sets up, once

1. **Join the Apple Developer Program** (US$99 a year) at
   <https://developer.apple.com/programs/enroll/>.
2. **Make a Developer ID Application certificate.** In Xcode: Settings ›
   Accounts › Manage Certificates › + › Developer ID Application (only the
   account holder can). Then in Keychain Access, export it *with its private
   key* as a `.p12` with a password.
3. **Make a notary key.** In App Store Connect › Users and Access ›
   Integrations › Team Keys, generate a key with the Developer role. Download
   the `.p8` (once only) and note its Key ID and the Issuer ID.
4. **Give them to the repository** (from the folder holding the files):

   ```sh
   base64 -i DeveloperID.p12 | gh secret set MAC_DEVELOPER_ID_P12
   gh secret set MAC_DEVELOPER_ID_P12_PASSWORD     # paste the .p12 password
   gh secret set APPLE_NOTARY_KEY_P8 < AuthKey_XXXXXXXXXX.p8
   gh secret set APPLE_NOTARY_KEY_ID                # the Key ID
   gh secret set APPLE_NOTARY_ISSUER                # the Issuer ID
   gh variable set APPLE_TEAM_ID --body ABCDE12345  # your team ID (not secret)
   ```

5. Run a release (`gh workflow run release.yml`) and check the Mac job's log
   says `status: Accepted`.

**Once, on every Mac:** the first Developer ID release changes the app's
designated requirement (from the self-signed root to Apple's anchor and your
team), so macOS asks for Screen Recording and Accessibility one more time.
After that it stays put for every release, like today. Keep the self-signed
secrets until the first Developer ID release has shipped, so a rollback still
signs the old way.

### Check a release by hand

On the downloaded app, after unzipping:

```sh
codesign --verify --deep --strict --verbose=2 Demesne.app
codesign -dvv Demesne.app            # Authority=Developer ID Application…, flags=…runtime
xcrun stapler validate Demesne.app
spctl --assess --type execute --verbose=4 Demesne.app   # source=Notarized Developer ID
```

## Read more

- Apple, [Notarizing macOS software before distribution](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) and [Customizing the notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow) (notarytool, stapling)
- Apple, [Signing your apps for Gatekeeper](https://developer.apple.com/developer-id/) (what Developer ID is for)
- Apple, [Creating distribution-signed code for the Mac](https://developer.apple.com/documentation/xcode/creating-distribution-signed-code-for-the-mac) (why inside-out, not `--deep`)
- Apple, [Hardened Runtime](https://developer.apple.com/documentation/security/hardened-runtime) and [Resolving common notarization issues](https://developer.apple.com/documentation/security/resolving-common-notarization-issues)
- Bun, [Codesign a single-file JavaScript executable on macOS](https://bun.com/docs/guides/runtime/codesign-macos-executable) (the backends' entitlements)
- Electron, [Code signing](https://www.electronjs.org/docs/latest/tutorial/code-signing)
