# EMANS Report Cards (React + Google Sheet)

Teachers pick a class → a student → type the marks. The app shows **percentage, grade and class position**
live, writes a **positive teacher's remark automatically**, and downloads a designed **report card as PDF**
or as an **editable Word file**. Everything is saved in its **own Google Sheet** (not the attendance sheet).

- **1st Semester** – result on its own.
- **2nd Semester** – result on its own **and** the **Annual result** (1st + 2nd added together) with its own
  grade and position.

---

## Folder contents

| Folder | What it is |
|---|---|
| `upload/` | **The website.** Upload these files to Hostinger. |
| `google-apps-script/Code.gs` | The code for the Google Sheet (copy-paste once). |
| `source/` | The React source code, only needed if a developer wants to change the app. |

---

## Part 1 — Create the Google Sheet (10 minutes)

1. Go to **sheets.google.com** → **Blank spreadsheet**. Name it e.g. **Report Cards 2026-2027**.
2. Menu **Extensions → Apps Script**.
3. Delete the sample code, paste **all of `google-apps-script/Code.gs`**, press **Save** 💾.
4. Click **Deploy → New deployment** → ⚙️ **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - **Deploy** → allow the permissions (Advanced → Go to … → Allow).
   - **Copy the Web app URL** (ends with `/exec`).
5. Go back to the sheet and **reload the page**. A new menu **Report Cards** appears.
6. Click **Report Cards → 1. Set up this sheet** → OK.

## Part 2 — Fill in the sheet

| Tab | What to type |
|---|---|
| **Settings** | School Name, Campus, Address, Phone, **Current Session** (e.g. `2026-2027`), Principal Name, Pass Percentage (marks below it show in red) |
| **Classes** | Class name (`Nursery`, `KG`, `1` … `10`) · Order · Class Teacher name (printed on the card) |
| **Subjects** | Class · Subject · **Total Marks** (per semester) · Order. Rows with Class **`All`** are used by every class that has no rows of its own. Give a class its own rows to give it different subjects. |
| **Grades** | Min % · Grade · Remark (already filled: A+ 90, A 80, B 70, C 60, D 50, E 40, F 0 — change freely) |
| **Traits** | The tick boxes (Leadership, Reading, Art…). Add rows to add more, or write `no` in **Show** to hide one. |
| **Students** | Leave **Student ID empty** (filled automatically) · Class · Roll No · Student Name · Father Name · Gender (`M`/`F`, used for he/she in remarks) · Date of Birth · Active (`yes`, or `no` when a student leaves) |
| **Teachers** | Name · Username · **PIN** · Role (`admin` sees all classes, `teacher` only theirs) · Classes (`7` or `6, 7` or `all`) |

Default login: **admin / 123456** — change that PIN.

**Filled automatically — don't type here:**

| Tab | Contents |
|---|---|
| **Result Sheet** | Pick **Session / Class / Term** (1st, 2nd, Annual) from the dropdowns → full class result with every subject, total, %, grade and position. |
| **Results** | One row per student per term: obtained, total, %, grade, position, ticked traits, attendance, remarks. |
| **Marks** | Every mark of every subject (full history, all sessions). |

New session next year: change **Current Session** in Settings. Old sessions stay and can be chosen in the
app (menu → Session) and in the Result Sheet dropdown.

## Part 3 — Put the website on Hostinger

1. Open `upload/config.js` with Notepad and paste the Web app URL:
   `apiUrl: 'https://script.google.com/macros/s/…/exec',`
2. Hostinger → **File Manager** → `public_html` → create a folder, e.g. `school/results`.
3. Upload **everything inside `upload/`** (index.html, config.js, manifest.json and the `assets` folder).
4. Open `https://mskeditors.com/school/results/` → log in.
5. On phones: browser menu → **Add to Home Screen** to use it like an app.

## Daily use

1. Choose **1st** or **2nd Semester** at the top.
2. Tap the class → tap a student.
3. Type the marks (press **Enter** to jump to the next subject). Type **A** if the student was absent
   (counts as 0).
4. Tick the student's qualities, optionally type attendance (e.g. 182 of 190 days).
5. The remark writes itself as you go. Want to change it? Just type in the box. Tap
   **✨ Write automatically** to bring the automatic one back.
6. **Save & next ›** saves and opens the next student. Saving happens in the background, so you never wait.
   The top bar shows **Saving…** / **✓ Saved**. With no internet, the marks are kept on the phone and sent later.
7. **Report card** → preview → **⬇ PDF** (to print / WhatsApp) or **⬇ Word** (to edit in Word / Google Docs).
8. On the class page: **⬇ All PDF** downloads the whole class in one PDF (one page per student),
   **⬇ All Word** in one Word file. **Result sheet** shows the class ranking.

## Good to know

- **Position** counts only students with **all** subjects entered. Equal percentages share a position
  (1st, 2nd, 2nd, 4th).
- **Annual** = 1st + 2nd semester marks added. It appears when both semesters are complete.
- Changed total marks or grade limits after entering marks? **Report Cards → Recalculate all results**.
- Updating the code later: paste the new Code.gs → Save → **Deploy → Manage deployments → ✏️ → New version → Deploy**.

---

## GitHub + automatic updates on Hostinger

Every push to the **main** branch builds the app and uploads it to Hostinger by itself
(`.github/workflows/deploy.yml`). It takes about 1–2 minutes; watch it in the repo's **Actions** tab.

**One-time setup**

1. **Hostinger → Files → FTP Accounts → Create FTP account.** Set its directory to the website folder,
   e.g. `public_html/school/results`. Note the **FTP IP/hostname**, **username** and **password**.
2. **GitHub repo → Settings → Secrets and variables → Actions → New repository secret**, add four:

   | Name | Value |
   |---|---|
   | `APP_API_URL` | the Apps Script Web app URL (ends with `/exec`) |
   | `FTP_SERVER` | the FTP hostname / IP from Hostinger |
   | `FTP_USERNAME` | the FTP username |
   | `FTP_PASSWORD` | the FTP password |

3. **Actions** tab → **Deploy to Hostinger** → **Run workflow** (or just push a change).

The Web app URL lives only in the secret, never in the code, so the repository can stay private or public.
`google-apps-script/Code.gs` is not uploaded automatically: when it changes, paste it into Apps Script and
deploy a **New version** (see above).
