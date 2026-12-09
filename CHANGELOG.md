# Changelog

All notable changes to this project will be documented in this file.

## v0.8.2

[compare changes](https://github.com/pengelbrecht/nuxt-supabase-team-auth/compare/v0.8.1...v0.8.2)

### 🩹 Fixes

- Handle hash-format password reset links on the confirm page ([0b8f880](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/0b8f880))
- Show the reset form for hash recovery links from the cookie session ([17fd001](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/17fd001))
- Keep recovery sessions in memory until the new password is saved ([0406974](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/0406974))
- Use Nuxt UI semantic text colours so module text follows dark mode ([b5fec10](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/b5fec10))

### ❤️ Contributors

- Peter Engelbrecht ([@pengelbrecht](http://github.com/pengelbrecht))

## v0.8.1

[compare changes](https://github.com/pengelbrecht/nuxt-supabase-team-auth/compare/v0.8.0...v0.8.1)

### 🚀 Enhancements

- Remove member deactivates instead of deleting the account ([3e34495](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/3e34495))

### 📖 Documentation

- Wrap long README lines (markdownlint MD013) ([181aa6a](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/181aa6a))

### ❤️ Contributors

- Lars <lars@gunnersen.net>

## v0.8.0

[compare changes](https://github.com/pengelbrecht/nuxt-supabase-team-auth/compare/v0.7.11...v0.8.0)

### 🚀 Enhancements

- Custom team roles via module option ([baf54c3](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/baf54c3))

### ❤️ Contributors

- Peter Engelbrecht ([@pengelbrecht](http://github.com/pengelbrecht))

## v0.7.11

[compare changes](https://github.com/pengelbrecht/nuxt-supabase-team-auth/compare/v0.7.10...v0.7.11)

### 🤖 CI

- **release:** Publish via npm trusted publishing; fix pack step; drop stale icon peer ([4eb2bee](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/4eb2bee))

### ❤️ Contributors

- Peter Engelbrecht ([@pengelbrecht](http://github.com/pengelbrecht))

## v0.7.10

[compare changes](https://github.com/pengelbrecht/nuxt-supabase-team-auth/compare/v0.7.9...v0.7.10)

### 🚀 Enhancements

- **confirm:** Explain expired links and let invitees request a new invite ([8d239c8](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/8d239c8))

### 🩹 Fixes

- **invites:** Re-send on re-invite, page through all users, resend keeps role ([e0044b1](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/e0044b1))
- Stale callback tests, signIn hang without an auth listener, pin Supabase CLI in CI ([a70e6cc](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/a70e6cc))

### 🏡 Chore

- Move pnpm overrides to pnpm-workspace.yaml ([9adb3e6](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/9adb3e6))

### ✅ Tests

- Re-inviting a pending user re-sends instead of failing ([b993226](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/b993226))

### 🤖 CI

- Run CI on the pnpm the repo uses; fix README markdown lint ([a70d481](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/a70d481))
- Run the DB tests against the local Supabase the job starts ([3d4e6d1](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/3d4e6d1))
- Diagnose Supabase port bind failure ([07d6809](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/07d6809))
- **release:** Start Supabase before the release tests ([f6d0229](https://github.com/pengelbrecht/nuxt-supabase-team-auth/commit/f6d0229))

### ❤️ Contributors

- Peter Engelbrecht ([@pengelbrecht](http://github.com/pengelbrecht))

## [0.7.9] - 2026-10-28

### 🐛 Bug Fixes

- **Remove the 2-second wait from every server-rendered page** — The global auth middleware (`auth.global.ts`) polled `isLoading` for up to 2 seconds before doing anything else, on every route including public ones. The team-auth state is only initialised in the browser, so on the server `isLoading` never clears and every SSR request waited the full timeout (logging `Auth loading timeout in middleware, proceeding anyway`). A signed-out request to a protected route waited twice, because the redirect to the login page runs the middleware again. The middleware now classifies the route first (public routes return immediately) and, on the server, decides from the cookie-based Supabase user (`useSupabaseUser()`) without waiting. On the client it still waits for the session restore before guarding protected routes, so the gh#52 fix is unchanged.
- **`require-auth`, `require-team`, `require-role`, `requireSuperAdminForImpersonation` during SSR** — These waited 2–5 seconds on the server and then redirected *signed-in* users to the login page, because `currentUser` is always `null` on the server. On the server they now only redirect signed-out users (from the Supabase user) and leave team and role checks to the client, which runs route middleware again on hydration.
- **`redirect-authenticated`, `impersonation`, `blockDuringImpersonation` and the factory variants** now return immediately on the server instead of waiting; their checks run on the client as before.
- **Named middleware no longer misjudge a signed-in user on a hard navigation** — `redirect-authenticated`, `require-auth`, `require-team` and `require-role` broke out of their client-side wait as soon as `currentUser` (or team/role) was `!== undefined`, but those start as `null` during hydration, so the check fired on the first tick — the same bug gh#52 fixed in `auth.global`. Previously this was mostly hidden because the global middleware had already waited for `isLoading`; now that public routes skip that wait, it would have shown up (for example, a signed-in user opening `/login?redirect=…` stayed on the login page). The loops now poll `isLoading` only.

### 🔧 Technical Changes

- The team-auth `loading` flag is deliberately left `true` on the server: it is serialised into the payload, and the client relies on it to wait for the session restore on hydration.
- New `src/runtime/utils/ssr.ts` (`isServerRender()`) so the server/client switch can be unit-tested. Re-enabled the skipped SSR middleware test and added `tests/middleware/ssr.test.ts`.

## [0.7.8] - 2026-10-28

### 🔧 Technical Changes

- Upgrade to Nuxt 4.6.3: the `@nuxt/kit` dependency (and `nuxt` / `@nuxt/schema` dev dependencies) now require `^4.6.3`; Node 24 pinned via `.nvmrc`. See commit `14cf041`.

## [0.7.7] - 2026-05-18

### 🐛 Bug Fixes

- **Fix hard-nav redirect for authenticated users (gh#52)** — The global auth middleware (`auth.global.ts`) could redirect a signed-in user to `/login` on a hard navigation into a protected route. The wait loop in the middleware broke out as soon as `currentUser.value !== undefined`, but `currentUser` starts as `null` during hydration on a hard nav — so the check fired on the first tick before the session restore had completed. The loop now polls `isLoading` only, letting the 2-second safety timeout do its job. Most commonly observed when landing on a deep protected URL from an email link, bookmark, or pasted URL.

### 🔧 Technical Changes

- Bump `@nuxtjs/supabase` floor from `^2.0.0` to `^2.0.7` so consumers automatically pick up upstream PR #594, which restores session + user claims before middlewares run in SPA mode.

### ⚠️ Known Limitations (upstream)

A few related races still exist in `@nuxtjs/supabase` itself and are outside this module's control:

- **[nuxt-modules/supabase#611](https://github.com/nuxt-modules/supabase/issues/611)** — `useSupabaseUser()` can still return `null` in middlewares on refresh when `ssr: false` *and* `useSsrCookies: true` (the default). Affects pure-SPA setups that also use server-side auth APIs.
- **[nuxt-modules/supabase#605](https://github.com/nuxt-modules/supabase/issues/605)** — The same combo silently breaks SPA refresh and isn't documented upstream.
- **[nuxt-modules/supabase#606](https://github.com/nuxt-modules/supabase/issues/606)** — `page:start await getClaims()` can hang every navigation when the JWKS fetch stalls.

If you hit one of these, watch those upstream issues for a fix rather than filing here.

## [0.5.4] - 2025-09-15

### 🐛 Bug Fixes

- **Fixed module pages node_modules compatibility** - Made all implicit imports explicit in module pages (accept-invite, auth/confirm, auth/callback, auth/forgot-password)
- **Restored definePageMeta functionality** - Properly import and use `definePageMeta` and `defineOptions` instead of removing them
- **Enhanced page import reliability** - All module pages now work correctly when installed in node_modules with explicit imports from `#imports`

## [0.5.3] - 2025-09-12

### 🐛 Bug Fixes

- **Fixed module page compatibility** - Removed `definePageMeta` and `defineOptions` from accept-invite page to ensure proper functionality when installed in node_modules
- **Improved module page architecture** - Module pages now work correctly without relying on Nuxt auto-imports that aren't available in node_modules

## [0.5.2] - 2025-08-29

### 🐛 Bug Fixes

- **Fixed Cloudflare Workers compatibility** - Replaced `jsonwebtoken` with `jose` library to resolve `superCtor.prototype` runtime errors in Cloudflare Workers environment
- **Improved edge runtime support** - The module now works seamlessly in modern edge runtimes including Cloudflare Workers, Vercel Edge Runtime, and Deno Deploy

### 🔧 Technical Changes

- Replace `jsonwebtoken ^9.0.2` with `jose ^5.9.6` for better web standards compliance
- Update JWT signing logic in impersonation endpoints to use `jose.SignJWT`
- Update JWT verification logic to use `jose.jwtVerify`
- Remove `@types/jsonwebtoken` dev dependency
- Maintain identical JWT functionality while improving runtime compatibility

## [0.4.0] - 2025-07-02

### 🎉 First Stable Release

This is the first stable release of `nuxt-supabase-team-auth` with all critical bugs resolved.

### 🐛 Bug Fixes

- **Fixed Team Members dialog not opening from UserButton dropdown** - Resolved component unmounting issue during loading states
- **Fixed authentication state management** - Prevents UI from unmounting during data loading operations
- **Stabilized dialog/modal system** - All dialogs now work consistently across the application

### ✨ Features

- Complete team-based authentication system for Nuxt 3
- Supabase integration with RLS policies
- Role-based access control (owner, admin, member, super_admin)
- Team management UI components
- User profile management
- Team invitations system
- Impersonation support for super admins
- CLI tool for database setup and migrations
- Full TypeScript support

### 🔧 Technical Improvements

- Comprehensive test suite with 126+ tests
- Proper error handling throughout
- Consistent component patterns
- Clean module architecture
- Extensive documentation in CLAUDE.md

### 📝 Notes

All previous versions (0.1.x - 0.3.x) were development/debug releases and should not be used in production.