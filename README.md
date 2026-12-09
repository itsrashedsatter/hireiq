# HireIQ — Sprint 2: F8 & F9 (PHP / Laravel 13 + MySQL 8.0 + Blade)

**CSE470 – Software Engineering (Group 10)**  
**Member 3:** Mehrab Arefin (ID: 22301510)  
**Features:**
- **F8:** Applicant Pipeline (Kanban) Management
- **F9:** Interview Scheduling & Conflict Detection

---

## Architecture (Strict MVC + Service Layer)

- **Models (`app/Models/`)**:
  - `Application.php`: Enforces Kanban stage transition rules (`ALLOWED_TRANSITIONS`), blind screening name masking, and relationships (`jobPosting()`, `stageHistories()`, `interviews()`).
  - `PipelineStageHistory.php`: Stores every Kanban move (`from_stage`, `to_stage`, `moved_by`, `moved_at`, `notes`).
  - `Interview.php`: Stores scheduled/rescheduled/cancelled interviews with `overlappingTime` scope and `panelMembers()` (`BelongsToMany`).
  - `InterviewerAvailability.php`: Weekly availability windows per interviewer.
  - `JobPosting.php`, `AuditLog.php`, `User.php`.
- **Services (`app/Services/`)**:
  - `InterviewSchedulingService.php`: Enforces panel availability windows, prevents interviewer double-booking, prevents candidate double-booking, and records `AuditLog` entries inside DB transactions.
- **Controllers (`app/Http/Controllers/`)**:
  - `PipelineController.php` (F8 Kanban board & validated stage moves)
  - `InterviewController.php` (F9 Monthly/Weekly/List calendar, schedule, reschedule, cancel, availability manager)
  - `AuthController.php` (Session authentication)
- **Blade Views (`resources/views/`)**:
  - `pipeline/index.blade.php` (6-column HTML5 drag-and-drop Kanban board + Stage Movement History log)
  - `interviews/index.blade.php` & `interviews/show.blade.php` (Monthly/Weekly/List calendar + scheduling & availability forms)

---

## Setup & Run (XAMPP MySQL)

1. Start **MySQL** in **XAMPP Control Panel** and create a database named `hireiq` in `http://localhost/phpmyadmin`.
2. Ensure `.env` has MySQL configured (`DB_CONNECTION=mysql`, `DB_DATABASE=hireiq`, `DB_USERNAME=root`).
3. Run migrations and seed demo data (using PHP 8.2+):
   ```powershell
   php artisan migrate --seed
   php artisan serve
   ```
4. Open `http://127.0.0.1:8000` and sign in with `recruiter@hireiq.test` / `Password123!`.

---

## Automated Tests

```powershell
php artisan test
```
