# DiffGuard

**Built for Cosmo Hacks 2026 — "Tech for Student & Community Life"**

> **One-Sentence Elevator Pitch:**  
> DiffGuard is a risk-analysis workbench that helps student teams, coding clubs, and school computer labs catch dangerous pull requests, leaked keys, and incompatible PC or Linux dual-boot hardware upgrades before anything breaks or wastes a tight budget.

---

## Devpost Summary

### Problem
Student developers, campus clubs, and community labs run on limited time, limited budgets, and shared equipment. Two costly mistakes happen constantly:
1. **Shipping risky code in group projects:** Under hackathon and coursework deadlines, student and open-source PRs slip broken configs, logic regressions, unhandled edge cases, and leaked API keys straight into `main`.
2. **Buying incompatible hardware or breaking lab machines:** Tight student and college lab budgets leave zero room for wrong CPU sockets, DDR4/DDR5 mismatches, undersized PSUs, GPU case clearance failures, 1080p/GPU bottlenecks, or Linux dual-boot driver and Secure Boot traps.

### Solution
DiffGuard brings both pre-flight safety checks into one fast, transparent workspace:
- **Code-Diff & PR Risk Analysis:** Paste a unified `git diff`, upload a patch file, or verify ownership of a GitHub repo to inspect risky changes, broken configs, leaked secrets, and missing test coverage with structured findings and drop-in fixes.
- **Fast Snippet Code Check:** Paste coursework, club, or script code in any of 18 languages to get a 0–100 rating (`A+`–`F`), 4-category scores, per-problem **Fix this** actions, a **Fix all** button, and optional cross-language conversion.
- **11-Point PC & Linux/OS Hardware Guard:** Audit budget student builds, college lab upgrades, and Linux dual-boot setups across all 11 components (`CPU`, `GPU`, `Motherboard`, `RAM`, `PSU`, `Storage`, `CPU Cooler`, `Case`, `OS/Drivers`, `Monitor`, and `Networking & Peripherals`). Every component gets its own distinct, non-duplicated technical assessment—never generic copy-paste filler—alongside an Overall Verdict (`SAFE`, `BOTTLENECK`, `WARNING`, or `CRITICAL (Do Not Install)`), a 0–100 Risk Score, Top 3 Risks, and Companion Upgrades.
- **Live Street Price Lookup:** Check current retail component pricing in multiple currencies (`USD`, `EUR`, `GBP`, `BDT`, `INR`, `CAD`, `AUD`) with source links so students and labs can plan upgrades realistically.

### Impact & Theme Fit
Every feature in DiffGuard is built to save student teams, open-source maintainers, and campus labs real money and debugging hours:
- Prevents secret leaks and last-minute merges in club websites, capstone APIs, and coursework repos.
- Helps students make safer first-time PC builds and dual-boot Linux cleanly for CS/engineering classes.
- Cuts wasted hardware spend in school and community labs by flagging socket, power, thermal, clearance, and display mismatches before purchase—and showing live market prices right beneath the report.

---

## Student & Community Workflows

### Code & PR Workflows
- **Club Website PR:** Checks auth, config changes, and exposed keys before merging club site updates.
- **Capstone API Check:** Balanced review for backend logic, validation bugs, and missing edge tests.
- **Lab Config / CI Check:** Security-first inspection of campus lab scripts and CI configs.
- **Missing Tests Audit:** Finds untested branches and boundary cases in open-source refactors.
- **Code Check Goals:** One-click goal chips for *Catch leaked API keys*, *Fix lab assignment bugs*, *Check null / edge crashes*, and *Verify clean error handling*.

### PC & OS Guard Presets (11 Unique Components)
- **Budget Student Build:** CS coursework & 1080p gaming build (Ryzen 5 5600 + RX 6600).
- **College Lab Upgrade:** Shared lab workstation GPU swap (checks existing PSU headroom and Linux/Windows dual-boot drivers).
- **Linux Dual-Boot Setup:** Dual-NVMe Fedora + Windows 11 check covering Secure Boot signing and Wayland/X11 behavior.
- **Club AI / Makerspace Rig:** Shared CUDA/Docker workstation audit with UPS load and thermal checks.

---

## All 11 Evaluated Hardware & OS Categories
1. **CPU (Processor)** — Socket match, generation, cores/threads, PCIe lanes, bottleneck % at 1080p/1440p/4K.
2. **GPU (Graphics Card)** — Length/slot clearance, VRAM limits, PCIe 4.0 vs 5.0, power connector type.
3. **Motherboard** — Socket compatibility, chipset features, BIOS updates, VRM thermals, M.2 lane sharing.
4. **RAM (Memory)** — DDR4 vs DDR5 compatibility, capacity, MT/s speed, XMP/EXPO, dual-channel layout.
5. **PSU (Power Supply)** — Wattage headroom, transient spikes, ATX 3.0/3.1 standard, native cables.
6. **Storage (SSD/HDD)** — NVMe Gen 3/4/5 compatibility, M.2 heatsink clearance, SATA port conflicts.
7. **CPU Cooler** — TDP rating, mounting bracket, air cooler height or AIO radiator clearance.
8. **Case (Chassis)** — Max GPU length, cooler height, PSU shroud clearance, airflow path.
9. **Operating System & Drivers** — Linux kernel/drivers/Wayland/CUDA/ROCm/Secure Boot and Windows 11 TPM/chipset notes.
10. **Monitor / Display** — Resolution vs GPU pairing, refresh rate, DisplayPort/HDMI bandwidth.
11. **Networking & Peripherals** — PCIe/M.2 card slots, USB power limits, UPS battery backup load.

---

## Local Setup

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env (server-side only; never exposed to the browser)
npm run dev
```

Build for production:

```bash
npm run build
```

---

## Windows (`Setup.exe`), Android (`.apk`) & Terms & Conditions

This repository includes an automated GitHub Actions pipeline (`.github/workflows/release-builds.yml`) that builds real installers and attaches them to a GitHub Release alongside [`TERMS.md`](./TERMS.md):

- **Windows (`DiffGuard-Setup.exe`):** Packaged with Electron + NSIS (`electron/main.cjs`, `electron-builder.yml`). Uses a guided installer (`oneClick: false`) that displays `TERMS.md` and requires users to click **I Agree** before installing.
- **Android (`DiffGuard.apk`):** Packaged with Capacitor (`capacitor.config.json`) with `TERMS.md` bundled inside the app assets.
- **How to generate the `.exe` and `.apk` on GitHub:**
  1. Push this project to GitHub.
  2. Open **Actions → Build Windows Setup.exe & Android APK → Run workflow** (or push a tag like `git tag v1.0.0 && git push origin v1.0.0`).
  3. Download `DiffGuard-Setup.exe`, `DiffGuard.apk`, and `TERMS.md` from your repository's **Releases** page.
- **Security Note:** Both installers connect over HTTPS to the hosted DiffGuard backend so your server-side `GEMINI_API_KEY` is never embedded inside the `.exe` or `.apk`.

---

## AI Disclosure & Credits

- **AI Assistance Disclosure:** DiffGuard uses server-side Gemini API calls (`@google/genai`) to analyze pasted code/diffs, generate suggested fixes and ratings, evaluate the 11 hardware/OS compatibility categories, and perform grounded web searches for component pricing. AI-generated risk scores, fixes, driver notes, and price estimates are **advisory only**—they are not a substitute for manufacturer spec sheets, physical case measurements, official distro/kernel docs, or human code review. Always verify critical clearances, power requirements, and code changes before buying parts or merging to production.
- **No Sensitive Key Exposure:** API keys remain strictly server-side (`server.ts`). Review history is stored locally in the user's browser (`localStorage`).
- **Credits:** Built for **Cosmo Hacks 2026** ("Tech for Student & Community Life") with React, TypeScript, Vite, Tailwind CSS, Express, Lucide icons, and `@google/genai`.
