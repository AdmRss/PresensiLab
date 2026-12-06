# PresensiLab — Phase 1 decision log

**Version:** 1.0-rc.2 · 2026-12-05

Status meanings: APPROVED = user selected policy; REFINEMENT = proposed implementation-independent safeguard adopted provisionally in this baseline and disclosed for review; CONDITIONAL = no activation before approval; VERIFY = unresolved external dependency. The original PDF is authoritative. No PRD, technical schema or implementation is finalized here.

| ID | Status | Decision and rationale | References |
|---|---|---|---|
| D-001 | APPROVED | Trusted operator seeds Aslab via Admin SDK; Aslab grants scoped Asprak assignment to existing eligible normal accounts; prevent self-promotion. | BR-001/002, AUTH-003 |
| D-002 | APPROVED | Assigned Asprak manages schedules and semester import; Aslab monitors only. Resolves assignment's incomplete delegation. | BR-007, SCH-002/003 |
| D-003 | CONDITIONAL | Include audited manual GPS override design, within grace; disabled until lecturer explicitly approves exception to Sprint 3. Supersedes earlier exclusion as design intent, not permission to enable. | BR-011, ATT-007 |
| D-004 | APPROVED | Successful check-in auto-withdraws pending leave atomically; approved leave blocks attendance. | BR-012, LEA-004 |
| D-005 | APPROVED | Aslab reads individual attendance only within managed labs, never edits. | BR-003, ATT-005 |
| D-006 | APPROVED | Audited reopening before original scheduled end on same local day; original cutoff unchanged, no duplicate opening push. | BR-008, SES-002 |
| D-007 | APPROVED | Configurable per-lab fixed fine; snapshot session policy and each fine amount. Gateway-compatible limits required. | BR-005/013, LAB-006, FIN-001 |
| D-008 | APPROVED | QR selected optional, rotating signed token + GPS, implement after mandatory scope. | BR-010, ATT-006 |
| D-009 | APPROVED | Render free Express, local HTTPS tunnel, manual/lazy reconciliation; Spark with no mandatory Blaze. | BR-013/014, ENV-001 |
| D-010 | APPROVED | Preserve category classification and sentiment analysis; AI never decides leave. | BR-012, LEA-002 |
| D-011 | APPROVED | Three distinct CSV imports, editable review, waiting registration, partial commit and explicit updates; server revalidates. | BR-006, IMP-001–004 |
| D-012 | APPROVED | GPS thresholds as initial policy: radius >=50 m, accuracy <=50 m, age <=30 s, Haversine and mock rejection. Test on actual campus. | BR-009, ATT-003 |
| D-013 | REFINEMENT | Server time is authoritative for lateness, contrary to last note proposing GPS time. Device timestamp checked for freshness only; avoid clock manipulation. Cold start mitigated by D-018/BR-008: session opening is a backend command that wakes the server before check-ins; residual risk documented in BR-005. | BR-005/008/009, ATT-008 |
| D-014 | REFINEMENT | Snapshot policy at first opening; suggested 10 min default, proposed 0–60 min range and duration bound; amount default unresolved. | BR-005 |
| D-015 | REFINEMENT | Course-scoped authorization allows different roles across courses; Asprak assignment revocation removes scope; operator must verify identity/NIM ownership. | BR-001/004 |
| D-016 | REFINEMENT | Stable globally unique lab code and fine_amount_idr in lab CSV; preserve UID and scoped membership keys; no raw Storage file. | BR-006 |
| D-017 | REFINEMENT | Protect history, atomic prospective transfers, immutable audit, no unrestricted edits; Asprak transfer interpretation subject to lecturer confirmation. | BR-004/015 |
| D-018 | REFINEMENT | Reject overlapping resource schedules and attendance after scheduled end; reopening strictly before end; use Asia/Jakarta. | BR-007/008 |
| D-019 | REFINEMENT | Local payment expiry provisional, reserve attempt before external call, reconcile unknown/late/duplicate provider outcomes. Durable notification events, no exact-once guarantee. | BR-013/014 |
| D-020 | REFINEMENT | QR default 45 seconds and GPS future skew tolerance 5 seconds proposed. Neither is required by PDF. | BR-009/010 |
| D-021 | REFINEMENT | Pending leave cannot be resubmitted after withdrawal; approved leave and attendance mutually exclusive; no absence fine. | BR-012 |
| D-022 | APPROVED | Priority tiers added: P0 PDF-graded/demo, P1 safety/correctness, P2 refinements/optional, Blocked conditional. Build P0 → P1 → P2; `[P2]` sub-rules fall back to the simpler stated behaviour. | REQUIREMENTS, BR header |
| D-023 | APPROVED | Semester session import gets its own CSV template (`kode_lab,pertemuan,tanggal,jam_mulai,jam_selesai,kelas`); SCH-003 downgraded to P2, single insert covers sessions until then. | BR-007, SCH-003 |
| D-024 | APPROVED | Diagram corrections: attendance flow checks scheduled end; payment flow adds Unresolved state for creation timeout/unknown result; session flow shows backend open command. Source in BR-016. | BR-016, ATT-002, PAY-002 |
| D-025 | APPROVED | NOT-003-AC03 (retryable failed push) deferred to P2. A-009 applies: push is sent after commit, failures are logged only, and the authoritative status is always visible in the app. | NOT-003, BR-013/014, A-009 |
| D-026 | APPROVED | Stamp text is ink; the status colour appears only in the border, with a tint fill (HADIR: primary border on primaryTint; TERLAMBAT: ink border on highlightTint). Resolves DESIGN's conflict with "no coloured text on white". | DESIGN §4 Stamp |
| D-027 | APPROVED | Render dropped (card verification failed). The Express backend runs locally and is exposed through an ngrok static HTTPS domain; the app sends `ngrok-skip-browser-warning: true`. The laptop must be running for demos and Duitku callbacks. Supersedes the Render references in D-009, BR-014, ARCHITECTURE and ARCHITECTURE_DECISIONS. | D-009, BR-014, ENV-001, V-005 |
| D-028 | VERIFY | Leave AI (V-002, partly resolved 2026-12-06). Owner-approved labels: category sakit / keluarga / akademik / transportasi / lainnya; sentiment positif / netral / negatif. The gateway (AI_BASE_URL) answers an OpenAI-compatible `GET /models` (`{data:[{id, owned_by, supported_endpoint_types:["openai"], model_type}]}`, 15 text models, no pricing metadata). `POST /chat/completions` returned HTTP 502/503 for all three candidates tried (gpt-5.4-mini, gpt-5.3-codex-spark, gpt-5.6-luna; 5 calls each, the approved limit), so no response shape, model choice or JSON reliability is verified yet. The adapter sends only the reason, validates the reply against the labels and stores `aiStatus=failed` on any error; LEA-002 stays unverified until a successful call. Re-test 2026-12-07: `POST /chat/completions` returned a Cloudflare HTTP 502 "Bad gateway" page for gpt-5.4-mini and gpt-5.6-luna while `GET /models` still answered 200; V-002 stays open and the fallback is active (see D-031). | BR-012, LEA-002, V-002 |
| D-029 | VERIFY | Duitku Sandbox (V-003/V-004, mostly resolved 2026-12-06). docs.duitku.com refuses automated fetches (HTTP 403), so the source is Duitku's official library https://github.com/duitkupg/duitku-php (Duitku/Pop.php, Duitku/Config.php, tests/CreateInvoiceTest.php, tests/TransactionStatusTest.php, example/composer/Callback.php) plus sandbox calls with the merchant credentials. **Product:** Duitku POP hosted page; no `paymentMethod` is sent, the customer chooses the channel, so the app has no channel picker. **Create:** `POST https://api-sandbox.duitku.com/api/merchant/createInvoice`, JSON `{paymentAmount, merchantOrderId, productDetails, email, customerVaName, itemDetails[{name, price, quantity}], callbackUrl, returnUrl, expiryPeriod}` (expiryPeriod in minutes; we request 60); headers `x-duitku-merchantcode`, `x-duitku-timestamp` (Unix ms), `x-duitku-signature` = SHA-256 hex of merchantCode + timestamp + apiKey. Response `{merchantCode, reference, paymentUrl, amount, statusCode:"00", statusMessage:"SUCCESS"}` (verified). **Status:** `POST https://api-sandbox.duitku.com/api/merchant/transactionStatus`, JSON `{merchantCode, merchantOrderId, signature}`, signature = MD5 hex of merchantCode + merchantOrderId + apiKey; statusCode 00 success, 01 pending, anything else failed or expired; response fields merchantOrderId, reference, amount, fee, statusCode, statusMessage. Verified: an invoice whose customer has not yet chosen a channel answers HTTP 400 "Transaction not found". **Callback:** `POST`, `application/x-www-form-urlencoded`, fields merchantCode, amount, merchantOrderId, productDetail, additionalParam, paymentCode, resultCode, merchantUserId, reference, signature, spUserHash; signature = MD5 hex of merchantCode + amount + merchantOrderId + apiKey; resultCode 00 = success (the library comments disagree on 01, so only 00 settles and anything else triggers a status query). The official example answers HTTP 200 after processing and HTTP 400 on an invalid signature; an exact acknowledgement body and the retry policy are not stated in any source read (still open under V-003). **Channels:** sandbox `getpaymentmethod` lists 24 channels, fee 0, for Rp1.000/5.000/10.000 (no amount filtering). **Amounts:** createInvoice accepted Rp100, Rp1.000 and Rp10.000; per-channel minimums applied on the hosted page are not documented in any source read (V-004 open for channel minimums). The return URL never settles a payment. **Sandbox evidence (2026-12-07):** a real attempt (Rp10.000, created through `POST /fines/:id/checkout`) was paid via the Duitku demo page https://sandbox.duitku.com/payment/demo/demosuccesstransaction.aspx with BCA VA; the callback arrived once through the ngrok domain at 01:06:54 WIB, the signature and amount verified, payment and fine settled in one transaction, and `transactionStatus` returned statusCode 00 SUCCESS. The HTTP 200 empty-body acknowledgement caused no retries. | BR-013, PAY-001–005, V-003, V-004 |
| D-030 | APPROVED | Reconciling Duitku "Transaction not found" (approved by the owner 2026-12-07, follows from D-029): for a `pending` attempt before its expiry it means "customer has not chosen a channel yet" and changes nothing; after the attempt's expiry, or for a `creating` attempt whose checkout URL was never received (nobody can pay it), it is treated as nonpayable (`expired` / `failed`) and a new attempt with a new order ID is allowed. A verified success always wins, including after local expiry. | BR-013, A-019, PAY-002/005 |
| D-031 | APPROVED | LEA-002 AI integration is blocked by the provider gateway outage (Cloudflare HTTP 502 on chat completions, 7 Dec 2026). The asprak instructed us to continue without it. The adapter stays in place with the verified fallback: the leave request is saved, `aiStatus` becomes `failed`, the Asprak decides without AI, and a retry is available. Re-test before the demo; if the gateway works, set `AI_MODEL` and LEA-002 passes without code changes. | LEA-002, V-002, D-028 |

## Verification and approval register

| Gate | Evidence required | Effect if unresolved |
|---|---|---|
| V-001 Lecturer manual override | Written approval of explicit GPS exception | ATT-007 stays disabled; mandatory scope unaffected |
| V-002 Instructor AI API | Actual contract, credentials, categories/sentiment labels and sandbox response | LEA-002 integration cannot be marked passed; leave flow still works without AI |
| V-003 Duitku API variant | Merchant sandbox API version, active channel(s), signature/callback format and required acknowledgement, actual retry behavior | PAY-001–005 external integration not verified; no guessed signature |
| V-004 Fine range | Sandbox checkout with chosen amount(s) and channel(s), provider expiry limits | Do not adopt Rp2,000 default or finalize acceptable range until verified |
| V-005 Render and Spark | Verify actual free-tier limits, wake-up and public HTTPS callback, Firebase quotas and supported FCM delivery | Demo reliability remains unverified; manual reconciliation available |
| V-006 GPS | Test campus conditions and emulator mock handling | Initial thresholds remain provisional |
| V-007 Identity | Define trusted NIM/account matching evidence, operator and Aslab authorization list | Do not activate privileged production accounts based on unverified self-assertion |
| V-008 PDF ambiguities | Confirm transfer wording (aslab vs asprak) and assignment of schedule CRUD if grading depends on them | Use stated policy, explicitly label interpretation |
| V-009 Remaining operational policies | Department session import format, cancellation/reschedule handling, audit/staging retention, allowed grace range, server time/network delay policy | Review refinements before implementation; no silent invention |
| V-010 Maps/native | MapLibre tile/style provider, license, Expo native versions and device testing | Technical planning gate; not a new product requirement |

## Lecturer question pack (send now)

Covers V-001, V-002 and V-008. Ready to send:

> Selamat [pagi/siang], Bapak/Ibu. Kami dari kelompok [nama/kelas] ingin mengonfirmasi beberapa hal terkait Sprint 4 PresensiLab:
>
> 1. **API AI:** Mohon informasi endpoint, cara autentikasi, format request/response, serta label kategori dan sentimen yang dikembalikan. Apakah satu API sudah mengembalikan klasifikasi dan analisis sentimen sekaligus?
> 2. **Presensi manual oleh Asprak:** Jika perangkat praktikan bermasalah (GPS/koneksi), apakah Asprak boleh mencatat presensi secara manual tanpa validasi lokasi, selama masih dalam masa toleransi dan dicatat alasannya? Sprint 3 menyebutkan presensi yang tidak memenuhi ketentuan lokasi tidak boleh dicatat sebagai hadir, sehingga kami ingin memastikan.
> 3. **Pemindahan:** Pada Sprint 4 tertulis Aslab dapat memindahkan praktikan antar laboratorium. Apakah Aslab juga perlu dapat memindahkan Asprak?
> 4. **Jadwal dan sesi:** Pada Sprint 4, siapa yang berwenang membuat/mengubah jadwal dan sesi praktikum, Asprak atau Aslab?
>
> Terima kasih, Bapak/Ibu.

## External evidence checked 2026-12-05

- [Duitku FAQ](https://www.duitku.com/en/frequently-asked-questions/): published minimum amount of IDR 10,000; applicability to the specific enabled sandbox payment channels is untested.
- [Duitku API reference](https://docs.duitku.com/api/id/): payment-method API, channel-dependent expiry and payment amount constraints. The requested 60-minute expiry is not universally honored. Exact merchant configuration and callback behavior remain unverified.
- [Expo Location documentation](https://docs.expo.dev/versions/latest/sdk/location/): timestamp and optional mock-location indicator are exposed; device-reported values do not prove authenticity. Exact installed SDK must be checked during technical planning.

High confidence in source-backed requirements and the need for trusted authorization and settlement. Medium confidence in practical GPS threshold suitability and free-hosting reliability pending actual tests. No claim that implementation, merchant account, or lecturer API has been audited.

## Baseline disposition

The 48 requirements (now prioritized P0/P1/P2/Blocked) and 199 requirement-level acceptance criteria are consolidated; seven cross-feature E2E checks supplement them. This is an approval candidate, not a fully frozen unconditional baseline. Review refinements D-013–D-021, retain the V-gates, and record approval before advancing to Phase 2. Do not require every technical verification to be completed before drafting the eventual PRD; carry gates explicitly into planning without inventing results.
