# DiffGuard — Terms & Conditions

**Last Updated:** December 2026  
**Project:** DiffGuard (Cosmo Hacks 2026 — "Tech for Student & Community Life")

By installing, opening, or using the **DiffGuard** web app, Windows installer (`DiffGuard-Setup.exe`), or Android application (`DiffGuard.apk`), you agree to the following Terms & Conditions. If you do not agree, do not install or use this software.

---

## 1. Advisory Purpose Only — DiffGuard Can Give Wrong Answers
- DiffGuard provides automated **code-diff risk checks, snippet ratings/fixes, 11-point PC & Linux/Windows compatibility reports, and beta retail price estimates**.
- **DiffGuard can make mistakes and give wrong, incomplete, or outdated answers.** Automated analysis may miss real bugs or security vulnerabilities, flag safe code as risky, suggest broken fixes, misread hardware specs or OS driver compatibility, or report inaccurate prices.
- All risk scores, verdicts (`SAFE`, `BOTTLENECK`, `WARNING`, `CRITICAL (Do Not Install)`), code fixes, driver notes, and price ranges are **informational and advisory only**.
- **Always verify** manufacturer spec sheets, physical case/cooler clearances, power supply requirements, Linux/Windows driver documentation, and human code reviews before purchasing hardware, updating lab machines, or merging code into production.

## 2. Acceptable Use
You agree to use DiffGuard responsibly and lawfully. You must not:
- Paste credentials, private keys, or confidential data that you do not have permission to inspect.
- Attempt to bypass GitHub repository ownership verification checks or abuse rate-limited API endpoints.
- Misrepresent advisory outputs as certified engineering, security, or electrical safety guarantees.

## 3. Desktop (`Setup.exe`) & Android (`.apk`) Distribution
- **Windows (`DiffGuard-Setup.exe`):** Built via GitHub Actions and Electron/NSIS. Because hackathon releases may not use a paid commercial code-signing certificate, Windows SmartScreen may display an "Unknown Publisher" notice. Only download installers directly from the official GitHub Releases page for this repository.
- **Android (`DiffGuard.apk`):** Built via GitHub Actions and Capacitor. Only install APKs downloaded from the official GitHub Releases page for this repository.
- Installing either package requires accepting these Terms & Conditions.

## 4. Privacy & Local Storage
- Review history, theme preference, tutorial state, and Terms acceptance are stored **locally on your device** (`localStorage`).
- Submitted code snippets, PR diffs, and hardware lists are sent over HTTPS solely to the DiffGuard backend service to generate requested analyses. API keys are kept strictly server-side and are never included inside `.exe` or `.apk` builds.

## 5. No Warranty & Limitation of Liability
DiffGuard is provided **"AS IS"** without warranties of any kind, express or implied, including fitness for a particular purpose, accuracy, or non-infringement. To the maximum extent permitted by law, the project authors and contributors are not liable for hardware damage, data loss, overheating, failed builds, security incidents, or inaccurate retail pricing resulting from reliance on DiffGuard outputs.

## 6. Updates & Changes
These Terms & Conditions may be updated as DiffGuard evolves. Continued use after updates constitutes acceptance of the revised Terms.
