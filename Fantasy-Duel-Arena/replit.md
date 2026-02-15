# Duel Arena - replit.md

## Overview

Duel Arena is a card battle game built as a React Native / Expo application with an Express backend. Players engage in turn-based card duels against an AI enemy, placing monster, spell, and trap cards on a field in attack or defense mode. The game features animated battle effects, HP tracking, and a phase-based turn system (draw → main → battle → end → enemy turn). The frontend runs as a mobile/web app via Expo, while the backend serves API routes and static assets.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend (Expo / React Native)

- **Framework**: Expo SDK 54 with expo-router for file-based routing
- **State Management**: Local React state (`useState`) for game logic in `app/index.tsx`; TanStack React Query for server data fetching
- **Animations**: `react-native-reanimated` powers all battle effects, card animations, damage popups, and screen flashes
- **Routing**: expo-router with typed routes enabled. The app has a simple structure — a root layout (`app/_layout.tsx`) wrapping a single main screen (`app/index.tsx`) and a not-found page
- **Fonts**: Custom Google Font (Cinzel) loaded via `@expo-google-fonts/cinzel` for the medieval/fantasy theme
- **UI Components**: Custom components for game cards (`GameCard`), field card wrappers with animations (`FieldCard`), HP bars, battle log, mode selection modal, and battle visual effects (damage popups, attack lines, screen flash, shatter/spell effects)
- **Platform Support**: iOS, Android, and Web. Platform-specific adjustments exist (e.g., `WEB_TOP_INSET` in index.tsx, `KeyboardAwareScrollViewCompat` for web vs native)

### Backend (Express)

- **Framework**: Express 5 running on Node.js
- **API Pattern**: Routes registered via `server/routes.ts`, all prefixed with `/api`
- **CORS**: Dynamic CORS setup supporting Replit domains and localhost for development
- **Storage**: Currently uses in-memory storage (`MemStorage` class in `server/storage.ts`) with a Map-based user store. The interface (`IStorage`) is designed to be swapped for a database-backed implementation
- **Build**: Server is bundled with esbuild for production (`server:build` script)

### Database Schema (Drizzle ORM + PostgreSQL)

- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema**: Defined in `shared/schema.ts` — currently has a `users` table with `id` (UUID), `username`, and `password` fields
- **Validation**: Zod schemas generated from Drizzle schemas via `drizzle-zod`
- **Migrations**: Managed via `drizzle-kit push` command; migration output goes to `./migrations`
- **Note**: The database schema exists but the storage layer currently uses in-memory storage. When connecting to Postgres, swap `MemStorage` for a Drizzle-based implementation using the `DATABASE_URL` environment variable

### Shared Code

- `shared/schema.ts` contains database schema and types shared between frontend and backend
- Path aliases configured: `@/*` maps to project root, `@shared/*` maps to `./shared/*`

### Game Architecture

- Game state is a single `GameState` interface defined in `lib/gameData.ts`
- Cards have types (monster/spell/trap), rarities (common/rare/epic/legendary/nature), and modes (attack/defense)
- Card images are mapped through `lib/cardImages.ts` using require-based imports for three card types (dragon, assassin, healer) plus a card back and background
- The color theme is centralized in `constants/colors.ts` with a dark fantasy aesthetic (deep purples, golds, cyans)

### Development Workflow

- **Dev mode**: Two processes — `expo:dev` for the Expo frontend and `server:dev` for the Express backend (using tsx for TypeScript execution)
- **Production**: Static Expo build via custom `scripts/build.js`, server bundled with esbuild, served via `server:prod`
- **Replit Integration**: Environment variables like `REPLIT_DEV_DOMAIN` and `REPLIT_DOMAINS` are used for URL configuration and CORS

## External Dependencies

### Core Runtime
- **Expo SDK 54**: Mobile/web app framework
- **React 19.1** / **React Native 0.81.5**: UI framework
- **Express 5**: HTTP server

### Database
- **PostgreSQL**: Via `pg` driver (requires `DATABASE_URL` environment variable)
- **Drizzle ORM**: Type-safe SQL query builder and schema management
- **Drizzle Kit**: Schema migration tooling

### Key Libraries
- **TanStack React Query**: Server state management and data fetching
- **react-native-reanimated**: High-performance animations
- **react-native-gesture-handler**: Touch/gesture handling
- **expo-haptics**: Haptic feedback on mobile
- **Zod**: Runtime type validation (via drizzle-zod)
- **http-proxy-middleware**: Development proxy setup
- **patch-package**: Post-install patching of node_modules

### Environment Variables
- `DATABASE_URL`: PostgreSQL connection string
- `EXPO_PUBLIC_DOMAIN`: Public domain for API calls from the frontend
- `REPLIT_DEV_DOMAIN`: Replit development domain
- `REPLIT_DOMAINS`: Comma-separated list of Replit domains for CORS