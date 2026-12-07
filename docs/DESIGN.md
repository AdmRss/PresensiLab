# PresensiLab — Design system ("Stempel")

Version 1.0 | 2026-12-06. Source of truth for UI. Stitch HTML in `docs/design/stitch/` is **visual reference only** — never copy its web/Tailwind code into the app. Where Stitch and this file disagree, this file wins.

## 1. Concept

Attendance as getting your lab card stamped. Campus paper objects printed on a risograph: **tickets, rubber stamps, receipts, memo slips**. Playful and colorful, but flat, tidy and readable. No mascots, no gradients, no blurred shadows, no glassmorphism.

All UI text is Indonesian. Times use WIB (`08.00–10.00 WIB`), dates use Indonesian format (`SENIN · 7 DES 2026`), money uses `Rp10.000`.

## 2. Tokens

### Colors

| Token | Hex | Use |
|---|---|---|
| background | #F4EFE4 | Screen background (newsprint) |
| surface | #FFFDF8 | Cards, sheets, inputs, list containers |
| ink | #1A1A1A | Text, outlines, dashed rules, destructive buttons |
| textSecondary | #5E5A52 | Secondary text, placeholders, inactive nav |
| primary | #0078BF | Riso blue: primary buttons, active nav, links |
| onPrimary | #FFFFFF | Text on primary and on ink |
| primaryTint | #D6ECF8 | Blue tint |
| accent | #FF48B0 | Fluorescent pink: LIVE, errors |
| accentTint | #FFD8EE | Pink tint |
| highlight | #FFE800 | Riso yellow (use sparingly) |
| highlightTint | #FFF7B2 | Yellow tint |
| paperGrey | #E4E0D5 | Neutral/disabled fills |

Rules:
- Text on any colored fill is **ink** (#1A1A1A), except on primary and ink fills (white).
- Never put pink, yellow or blue **text** on white or newsprint. Color goes in fills, borders and stamps; text stays ink, except links and the active nav item in primary.
- Stat blocks and status chips use **tints**. Solid pink is reserved for LIVE and errors. Solid yellow is not used for blocks (fix from Stitch).

### Typography

| Token | Family | Size / line | Notes |
|---|---|---|---|
| displayLg | Archivo Black | 28 / 34 | Greetings, seat numbers ("P8") |
| headlineLg | Archivo Black | 22 / 28 | |
| headlineMd | Archivo Black | 18 / 24 | Screen titles, card titles, stamp text |
| titleMd | Plus Jakarta Sans Bold | 16 / 22 | Section titles |
| bodyLg | Plus Jakarta Sans Medium | 15 / 22 | |
| bodyMd | Plus Jakarta Sans Regular | 14 / 20 | Default body (never below 14) |
| labelLg | Plus Jakarta Sans SemiBold | 14 / 20 | Buttons, list titles |
| labelMd | Plus Jakarta Sans SemiBold | 12 / 16 | Chips, nav labels, tile labels only |
| monoLg | DM Mono Medium | 28 / 34 | Big numbers: distance, stat counts |
| monoMd | DM Mono Medium | 14 / 20 | Times, amounts |
| monoSm | DM Mono Medium | 12 / 16 | NIM, dates, status chip text |

**DM Mono is for data**: NIM, times, dates, distances, counts, Rupiah amounts, row numbers. Not for sentences.

React Native note: on Android, custom fonts ignore `fontWeight`. Use a separate family name per weight (e.g. `PlusJakartaSans_600SemiBold`), loaded with `@expo-google-fonts/archivo-black`, `@expo-google-fonts/plus-jakarta-sans`, `@expo-google-fonts/dm-mono`.

### Spacing, radius, borders, motion

- Spacing scale: xs 4, sm 8, md 12, lg 16, xl 24, xxl 32. Page margin 16.
- Touch target: minimum 48 dp for every tappable element (chips and toggles may look 36 dp tall but get `hitSlop` to 48).
- Radius: sm 6 (chips, stamps), md 8 (buttons, tiles, inputs), lg 10 (cards, lists), full (avatars, dots). Bottom sheet top corners 16.
- Borders: **1.5 dp ink** on cards, buttons, inputs, tiles, lists, nav top edge. Dashed 1.5 dp ink for perforations and list dividers.
- Elevation: none. Only the primary button has a **2 dp solid ink offset** (2 right, 2 down, no blur). On press it moves 2/2 and the offset disappears.
- Motion: state change 100 ms ease-out; surface enter 200 ms `cubic-bezier(0.2, 0, 0, 1)`. Stamp appears with scale 1.15 → 1 and fade-in over 200 ms.

### Textures

- **Paper grain** on the screen background: one small tiled PNG at very low opacity (≤ 4%). Optional; skip if it costs time.
- **Halftone dots** on stat blocks: tiled PNG of 1 px dots at 6 px spacing, ink at 14% opacity.

## 3. Status mapping (single source)

Every status chip is `monoSm` uppercase text on a tint, 1.5 dp border, radius 6. Same status → same chip everywhere.

| Domain | Status | Label | Fill / border |
|---|---|---|---|
| Attendance | on_time | HADIR | primaryTint / primary |
| Attendance | late | TERLAMBAT | highlightTint / ink |
| Attendance | excused | IZIN | accentTint / accent |
| Attendance | not yet (session open) | BELUM | paperGrey / ink |
| Attendance | absent (session closed) | TIDAK HADIR | surface / ink, dashed border |
| Session | scheduled | TERJADWAL | paperGrey / ink |
| Session | open | ● LIVE (Asprak, Aslab) / ● SESI DIBUKA (Praktikan); the label depends on the viewer's role (`sessionOpenLabel` in tokens.ts) | accent solid / ink, rotated −6° |
| Session | open but past end | WAKTU HABIS | highlightTint / ink |
| Session | closed | SELESAI | primaryTint / primary |
| Leave | pending | MENUNGGU | paperGrey / ink |
| Leave | approved | DISETUJUI | primaryTint / primary |
| Leave | rejected | DITOLAK | surface / ink |
| Leave | withdrawn | DIBATALKAN | paperGrey / ink, dashed |
| Fine | unpaid | BELUM DIBAYAR | accentTint / accent |
| Fine | paid | LUNAS | primaryTint / primary |
| Payment | creating | MEMPROSES | paperGrey / ink |
| Payment | pending | MENUNGGU BAYAR | highlightTint / ink |
| Payment | success | BERHASIL | primaryTint / primary |
| Payment | failed | GAGAL | accent solid / ink, with ✕ |
| Payment | expired | KEDALUWARSA | paperGrey / ink |
| Location | valid | LOKASI VALID | primaryTint / primary |
| Location | invalid | DI LUAR RADIUS / AKURASI RENDAH / GPS PALSU | accent solid / ink, with ✕ |
| Import row | valid | VALID | primaryTint / primary |
| Import row | warning | PERIKSA | highlightTint / ink |
| Import row | error | specific reason, e.g. NIM KOSONG | accent solid / ink |
| Import row | duplicate_in_file | DUPLIKAT · BARIS #03 | highlightTint / ink |
| Import row | already_exists | SUDAH ADA | primaryTint / primary, dashed |
| Import row | conflict_other_lab | DI LAB LAIN | accentTint / accent |
| Import row | waiting_registration | MENUNGGU REGISTRASI | paperGrey / ink |

Role chips (Praktikan / Asprak / Aslab): surface fill, ink border, `labelMd`. Never colored (fix from Stitch).

## 4. Components

Each component lives in `mobile/src/components/`. Reference screen in brackets.

| Component | Spec |
|---|---|
| **Screen** | Background color, optional grain, 16 dp horizontal padding, safe area. |
| **AppBar** | Optional 48 dp back IconButton (surface, ink border) + title in headlineMd. Optional right slot for a status chip. [presensi_dalam_radius] |
| **Button** | Variants: `primary` (primary fill, white label, ink border, 2 dp ink offset), `secondary` (surface, ink border), `destructive` (**ink fill, white label**; fix from Stitch, which used pink), `text` (primary label, underline). Height ≥ 48, radius 8, `labelLg`. Disabled: paperGrey fill, textSecondary label, no offset. Loading: label replaced with "Memproses…", still disabled. |
| **IconButton** | 48×48, surface, ink border, radius 8. |
| **TicketCard** | Surface, ink border, radius 10. Top section, perforation row (half-circle notch 12×24 dp on each side filled with background color + dashed ink line), bottom stub. Seat number ("P8") in displayLg primary at the right. [praktikan_beranda] |
| **Stamp** | Rotated −8°, 3 dp border in status color, inner 1 dp dashed border, text headlineMd in **ink**, fill = the status tint (D-026: HADIR primary border on primaryTint, TERLAMBAT ink border on highlightTint). Used only for recorded outcomes: HADIR, TERLAMBAT, IZIN DISETUJUI, LUNAS. [praktikan_presensi_tercatat] |
| **ReceiptStrip** | Surface, ink border on top and sides, monoMd content, zigzag bottom edge via one SVG polyline (12 dp teeth). Used for fines, payment summaries, financial totals. [praktikan_beranda, aslab_dashboard] |
| **MemoSlip** | Surface card with a small paper-clip icon at top-left and a 1.5 dp ink border; used for leave requests. Status shown with Stamp when decided, chip when pending. |
| **StatBlock** | Tint fill + halftone texture, ink border, radius 8. Label labelMd, value monoLg. Grid of 4 (Asprak) or 2×2 (Aslab). [asprak_rekap_sesi_live] |
| **StatusChip** | See §3. |
| **FilterChip** | Surface + ink border; selected = primary fill, white label. Height 36 visual / 48 hit. |
| **SegmentedControl** | Surface container with ink border, padding 4; selected segment primary fill + ink border. Used for Hari / Minggu / Bulan. [aslab_dashboard] |
| **DecisionToggle** | Joined buttons with ink borders. Options `Terima` / `Tolak`, plus `Perbarui` only for `already_exists` rows. Selected Terima = primary fill; selected Tolak = ink fill; selected Perbarui = highlightTint. Error rows: `Terima` disabled until the row validates. waiting_registration: Terima disabled; Tolak allowed (D-035). [aslab_tinjau_impor_praktikan] |
| **ListContainer / ListRow** | Container: surface, ink border, radius 10, dashed ink dividers. Row: min height 48, padding 12, left avatar or row number, title labelLg, subtitle monoSm, right chip or chevron. |
| **Avatar** | 36 dp circle, initials in monoSm, fill = tint of the person's current status. |
| **ShortcutTile** | Square ≥ 76 dp, tint fill, ink border, radius 8, 22 dp icon + labelMd. Four per row. [praktikan_beranda] |
| **BottomNav** | Surface, ink top border, 5 items, min height 60, icon 22 + labelMd. Active = primary, filled icon. |
| **BottomActionBar** | Fixed above BottomNav: background color, ink top border, 8 dp padding, 1–2 buttons. |
| **TargetRing** | SVG 180×140: dashed outer ring = radius (primary on primaryTint 45%), inner solid ring, center dot = lab, pink dot with ink border = user. Inside radius: dot inside. Outside: dot outside the outer ring and the ring stroke turns ink. [praktikan_presensi_dalam_radius] |

### Components not in Stitch (specified here)

| Component | Spec |
|---|---|
| **TextField** | Label labelLg above; input surface, 1.5 dp ink border, radius 8, height 48, bodyMd, placeholder textSecondary. Focus: 2 dp primary border. Error: 2 dp accent border + error text below in bodyMd ink with a pink ✕ icon. Helper text bodyMd textSecondary. Numeric fields (radius, grace, fine, coordinates) use monoMd for the value and a unit suffix (`m`, `menit`, `Rp`). |
| **FormSection** | Title in titleMd, fields stacked with 12 dp gap, dashed ink divider between sections. |
| **BottomSheet** | Surface, 1.5 dp ink top border, top radius 16, drag handle 32×4 ink centered 8 dp from top, title headlineMd, body, actions full-width at the bottom (primary on top, secondary below). Backdrop ink at 40%. Required by the PDF (Sprint 1): use for Tutup sesi confirmation, leave decision, transfer, edit import row, payment channel choice. |
| **ConfirmDialog** | Centered modal: surface, ink border, radius 10, title headlineMd, body bodyMd, two buttons side by side. Use only for short destructive confirmations; prefer BottomSheet otherwise. |
| **AiResultCard** | Dashed 1.5 dp ink border, surface fill, small label "SARAN AI" in monoSm. Shows category chip and sentiment chip (both paperGrey/ink, never status colors) and a line in bodyMd textSecondary: "Hanya informasi pendukung. Keputusan tetap di Asprak." States: loading ("Menganalisis…"), unavailable ("AI tidak tersedia" + text button "Coba lagi" for Asprak). Must never look like a decision. |
| **Banner** | Full-width strip under the AppBar: tint fill + ink border, icon + bodyMd. Variants: offline (paperGrey, "Tidak ada koneksi"), warning (highlightTint), error (accentTint). |
| **Toast** | Ink fill, white bodyMd, radius 8, bottom above nav, 3 s. For non-critical confirmations only; never for attendance or payment success (those use Stamp or status). |
| **EmptyState** | Centered: a dashed-border ticket outline illustration, headlineMd title, bodyMd text, optional button. Example: "Belum ada jadwal", "Tidak ada izin menunggu". |
| **LoadingState** | Skeleton blocks in paperGrey with radius matching the component; no spinners except inside buttons. |
| **MapMarker** | Lab: 28 dp ink-bordered pin, primary fill, white science icon; selected lab grows to 36 dp. User: 16 dp pink dot with 2 dp ink border. Lab detail opens in a BottomSheet with current and next sessions as ListRows. |

## 5. Screens

Reference file in brackets; everything else is composed from §4.

### Praktikan (nav: Beranda, Jadwal, Peta, Riwayat, Profil)
- **Beranda** [praktikan_beranda]: greeting, next-session TicketCard, ShortcutTiles (Presensi icon `where_to_vote`, not a QR icon), ReceiptStrip for unpaid fines.
- **Presensi** [praktikan_presensi_dalam_radius]: TicketCard header, TargetRing, distance in monoLg, accuracy row, location chip, note "Waktu presensi dicatat oleh server", buttons Kirim presensi / Perbarui lokasi. Outside radius: TargetRing outside state, error chip, Kirim presensi disabled, primary becomes "Coba lagi".
- **Bukti presensi** [praktikan_presensi_tercatat]: TicketCard + Stamp (HADIR or TERLAMBAT), "Tercatat di server · jarak 32 m". If late, add a ReceiptStrip "Denda Rp… dibuat" linking to Tagihan.
- **Jadwal**: list of TicketCards by day.
- **Ajukan izin**: session picker, TextField (multiline reason), submit. **Daftar izin**: MemoSlips with status.
- **Tagihan**: ReceiptStrips; detail BottomSheet with amount, session, status and "Bayar" / "Cek status". **Riwayat pembayaran**: ListRows with session, bill date, amount, transaction time, status chip.
- **Peta**: MapLibre + MapMarkers + lab BottomSheet.
- **Login / Daftar**: TextFields (email, password, NIM, nama), primary button, text link.

### Asprak (nav: Sesi, Jadwal, Izin, Peta, Profil)
- **Rekap sesi live** [asprak_rekap_sesi_live]: StatBlocks (tints only), search, FilterChips, roster ListRows, BottomActionBar with **destructive (ink)** "Tutup sesi" → BottomSheet confirmation. Before opening: primary "Buka sesi". After close within the allowed window: secondary "Buka ulang" → BottomSheet with reason TextField.
- **Jadwal / kelola sesi**: list + form (title, class, start/end) in a BottomSheet.
- **Izin**: list of pending MemoSlips; detail BottomSheet with reason, AiResultCard, buttons Setujui (primary) / Tolak (destructive).

### Aslab (nav: Dashboard, Lab, Impor, Keuangan, Profil)
- **Dashboard** [aslab_dashboard]: SegmentedControl, StatBlocks (all tints), session list rows with **location label** under the lab name and status chip, link "Riwayat kegiatan" (past sessions, same filter), ReceiptStrip for collected fines. Role chip neutral.
- **Lab**: list of labs; **Lab form**: FormSections for identity (code, name, location label), location (latitude, longitude, radius ≥ 50 m), policy (grace 0–60 menit, fine Rp). Lab detail: members list, Asprak list, single insert, transfer via BottomSheet.
- **Impor**: entry screen with three ListRows (Lab, Praktikan, Asprak), each with "Unduh template" (secondary) and "Pilih file CSV" (primary). **Tinjau impor** [aslab_tinjau_impor_praktikan] with the DecisionToggle rules above; edit row in a BottomSheet with TextFields.
- **Keuangan**: SegmentedControl + ReceiptStrip total + ListRows of paid fines.

## 6. Fixes applied to the Stitch references

1. Destructive buttons are ink-filled, not pink.
2. Presensi shortcut uses a location icon, not a QR icon (QR is deferred).
3. All stat blocks use tints; no solid yellow blocks.
4. Role chips are neutral (surface + ink).
5. Dashboard session rows show the location label; "Riwayat kegiatan" link added (PDF Sprint 4 §2).
6. Import error rows cannot be accepted until fixed; `already_exists` rows get a `Perbarui` option (BR-006).

## 7. Do / don't

Do: keep one primary action per screen; show server-confirmed results only (Stamp appears after the API returns success); use real Indonesian sample data; keep data in DM Mono.

Don't: add mascots, gradients, blurred shadows or new colors; rotate anything except Stamps and the LIVE chip; show colored text on white; use the Toast for attendance or payment results; style AI output like a decision.
