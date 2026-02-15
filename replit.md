# Duel Arena - replit.md

## Overview

Duel Arena is a fantasy card battle game built as a React Native / Expo application with an Express backend. Players engage in turn-based card duels against an AI enemy, placing monster, spell, and trap cards on a battlefield. The game features animated battle effects, HP tracking, and a dark fantasy aesthetic. The app targets iOS, Android, and Web platforms via Expo SDK 54.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend (Expo / React Native)

- **Framework**: Expo SDK 54 with expo-router for file-based routing (typed routes enabled)
- **Entry Point**: `app/index.tsx` is the main game screen; `app/_layout.tsx` is the root layout
- **State Management**: Local React state (`useState`) handles all game logic in `app/index.tsx`. TanStack React Query is available for server data fetching but the game itself runs client-side
- **Animations**: `react-native-reanimated` powers all battle effects — card animations, damage popups, screen flashes, attack lines, shatter effects, and spell effects (see `components/BattleEffects.tsx`)
- **Fonts**: Custom Google Font (Cinzel) for the medieval/fantasy theme, loaded via `@expo-google-fonts/cinzel`
- **UI Components**:
  - `GameCard` — renders individual cards with rarity glow, stats, and face-down state
  - `FieldCard` — wrapper around GameCard for field positioning with attack/defense animations
  - `HPBar` — animated health bar with shake effect on damage
  - `BattleLog` — displays current phase and action messages
  - `ModeModal` — modal for choosing attack vs defense position when placing a card
  - `BattleEffects` — damage popups, attack lines, screen flash, shatter, and spell visual effects
- **Game Data**: `lib/gameData.ts` defines all types (CardData, GameState, FieldSlot), card templates, and game initialization logic. Card images are mapped in `lib/cardImages.ts` using require-based imports
- **Color Theme**: Centralized in `constants/colors.ts` — dark fantasy palette (deep purples, golds, cyans, emeralds)
- **Platform Handling**: Platform-specific adjustments exist (web top/bottom insets, `KeyboardAwareScrollViewCompat` for web vs native)
- **Path Aliases**: `@/*` maps to project root, `@shared/*` maps to `./shared/*` (configured in tsconfig.json)

### Backend (Express)

- **Framework**: Express 5 on Node.js
- **Entry Point**: `server/index.ts` sets up the Express app with CORS, JSON parsing, and route registration
- **Routes**: Registered in `server/routes.ts`, all prefixed with `/api`. Currently minimal — the route file creates an HTTP server but has no application-specific endpoints yet
- **CORS**: Dynamic CORS supporting Replit domains and localhost for development
- **Storage**: `server/storage.ts` defines an `IStorage` interface and `MemStorage` implementation using an in-memory Map for users. This is designed to be swapped for a database-backed implementation
- **Build**: Server bundles with esbuild for production (`server:build` script outputs to `server_dist/`)
- **Static Serving**: In production, the server serves the Expo static web build. In development, it proxies to the Expo dev server

### Database (Drizzle ORM + PostgreSQL)

- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema**: Defined in `shared/schema.ts` — currently a single `users` table with `id` (UUID via `gen_random_uuid()`), `username` (unique), and `password`
- **Validation**: Zod schemas auto-generated from Drizzle schemas via `drizzle-zod`
- **Migrations**: Managed via `drizzle-kit push` (config in `drizzle.config.ts`), output to `./migrations`
- **Current State**: The database schema is defined but the storage layer uses in-memory storage (`MemStorage`). To connect to Postgres, replace `MemStorage` with a Drizzle-based implementation using the `DATABASE_URL` environment variable

### Key Scripts

- `npm run server:dev` — starts Express backend in development mode (uses tsx)
- `npm run expo:dev` — starts Expo dev server configured for Replit
- `npm run db:push` — pushes Drizzle schema to PostgreSQL
- `npm run server:build` — bundles server with esbuild
- `npm run server:prod` — runs production server
- `npm run expo:static:build` — builds static web export via custom build script

## External Dependencies

- **PostgreSQL**: Database (via `DATABASE_URL` env var), used with Drizzle ORM. Required for `db:push` and any future database-backed storage
- **Expo**: Mobile/web framework — handles builds, fonts, haptics, image picking, splash screen, and more
- **TanStack React Query**: Data fetching and caching library (configured in `lib/query-client.ts`)
- **Replit Environment**: The app reads `REPLIT_DEV_DOMAIN`, `REPLIT_DOMAINS`, `REPLIT_INTERNAL_APP_DOMAIN`, and `EXPO_PUBLIC_DOMAIN` for URL configuration and CORS
- **NPM Packages of Note**:
  - `react-native-reanimated` — animation engine
  - `react-native-gesture-handler` — touch gesture handling
  - `expo-haptics` — haptic feedback on card interactions
  - `expo-linear-gradient` — gradient backgrounds
  - `@expo-google-fonts/cinzel` — fantasy-themed typography
  - `http-proxy-middleware` — proxying in dev mode
  - `patch-package` — post-install patching (via `postinstall` script)