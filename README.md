# JyutPlay — Playful Everyday Cantonese

A gamified, beginner-friendly Cantonese learning web app built for **English-speaking kids and adults**, rooted in real conversational Hong Kong Cantonese.

## What Makes It Work

- **English-led, zero cold-start cliff:** New phrases are introduced with emojis, native-style Hong Kong audio, colour-coded Jyutping, pitch-contour arrows, literal translations, and bite-sized tips before you are quizzed.
- **6 Conversational Scenes (96 everyday phrases + 18 mini-dialogues):**
  1. **First Hello & Family** (`見面同屋企`) — Greetings, `唔該` vs `多謝`, natural family tones (`baa4 baa1`, `maa4 maa1`, `細佬`, `細妹`).
  2. **Dim Sum & Milk Tea** (`飲茶同茶餐廳`) — Ordering `蝦餃`, `燒賣` (`siu1 maai2`), `奶茶`, `凍檸茶`, and `唔該埋單`.
  3. **Out & About in HK** (`出街同搭車`) — `唔該借借`, MTR, buses, directions, and weather.
  4. **Market & Shopping** (`買嘢同街市`) — Prices (`幾多錢呀`), classifiers (`一個`, `兩個`), wet market staples, and `要唔要袋呀`.
  5. **Feelings & Daily Play** (`心情同日常生活`) — Emotions, warm apologies, routines, `一齊玩啦`, and `加油`.
  6. **Sound Like a Local** (`地道廣東話`) — Particles (`呀`, `啦`, `喎`, `㗎`, `咋`), reactions (`係咪呀`, `真係㗎`), and playful Hong Kong slang (`正呀`, `好犀利呀`, `論盡`, `無厘頭`).
- **Playful Multi-Modal Exercises:** Meet the Phrase, Listen & Pick, Meaning → Cantonese, Match the Pairs, Word-Tile Phrase Builder, Real Hong Kong Mini-Dialogues, Tone Detective ear training, Say It Out Loud (Web Speech pronunciation check), and optional Dictation Drill.
- **Gamification Without Punishment:** XP, daily goal bar, daily streak, combo badges, 1–3 star scene ratings, Web Audio sound effects (with mute toggle), and 6 collectible **Hong Kong Passport Stamps**.
- **Playful, Adult-Prioritized Everyday Learning:** Switch or add learner profiles (`🧋 Learner`, or add family profiles) right in the header so everyone keeps separate progress, XP, streaks, and Hong Kong Passport Stamps in one clean, playful experience.

## Develop & Test

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint
npm run build
npm run test:ui      # Playwright desktop + mobile (iPhone 14) UI suite
```

### Regenerating Neural Cantonese Audio

Pre-rendered `zh-HK` neural clips (`zh-HK-HiuMaanNeural` & `zh-HK-WanLungNeural`) live in `public/audio/` with 280ms lead-in silence padding so mobile audio hardware never clips opening syllables:

```bash
python3 scripts/build_conversational_data.py
uvx --with edge-tts python3 scripts/generate-audio-edge.py
```

`scripts/generate-audio.mjs` automatically generates espeak-ng `.wav` fallbacks at build time for any clip without an `.mp3`.

## Authentication & Unified Sync

- **Sign In (`middleware.ts` + `/login` + `/auth/callback`):** Uses `@supabase/ssr` with cookie-based sessions verified via `supabase.auth.getClaims()` on every request. Unauthenticated requests redirect cleanly to `/login` (email + password sign in and account creation).
- **Per-User Cloud Sync (`user_word_progress` + `user_stats`):** Every phrase review, XP gain, daily streak, star rating, display name/avatar, and Hong Kong Passport Stamp is tied to `auth.uid()` with strict Supabase RLS (`TO authenticated` + `(select auth.uid()) = user_id`), syncing automatically across desktop and iOS Safari.

## Licensing

Dictionary and reading data grounded in **CC-Canto** and **CC-CEDICT** (Pleco Software Inc., CC BY-SA 3.0).
