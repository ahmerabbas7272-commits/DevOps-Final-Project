# Smart University Student Management System (SUSMS)

## Quick start

Double-click **`start.cmd`** in the project folder. It starts everything and opens <http://localhost:3000>. Do this again after every restart of the computer.

Double-click **`stop.cmd`** to stop. Your data is kept.

The scripts use Docker Desktop if it is installed, and otherwise Docker inside WSL. After changing the code, rebuild with:

```powershell
.\start.cmd -Build
```

## CI/CD

Every push to `main` is picked up by Jenkins within two minutes and goes live only if every step passes. If a step fails after the deployment, the last good release is put back.

```mermaid
flowchart LR
    G[GitHub push] --> J[Jenkins]
    J --> T[Unit and API tests] --> S[SonarQube<br/>quality gate] --> D[Docker build] --> V[Trivy scan]
    V --> R[(Image registry)] --> F[Terraform<br/>namespaces, secrets] --> A[Ansible deploy] --> K[Kubernetes]
    K --> P[Playwright<br/>browser tests] --> M[Check Prometheus<br/>and Grafana]
```

| Tool | What it does here | Where |
|---|---|---|
| Git, GitHub | Source of the code, the pipeline and the server configuration | this repository |
| Jenkins | Runs the pipeline. Its users, plugins and jobs are created from code | `Jenkinsfile`, `jenkins/`, `ansible/roles/jenkins` |
| Docker | Builds the images and runs the tests | `backend/Dockerfile`, `frontend/Dockerfile` |
| SonarQube | Code quality and test coverage. A failed quality gate stops the release | `sonar-project.properties` |
| Trivy | Looks for vulnerabilities, leaked secrets and unsafe settings | `Jenkinsfile` |
| Terraform | Cluster namespaces and generated passwords; optional EC2 worker instances | `terraform/platform`, `terraform/aws` |
| Ansible | Installs every tool on the server, and deploys each release | `ansible/` |
| Kubernetes (k3s) | Runs the application, MySQL and monitoring | `k8s/` |
| Playwright | Signs in and uses the live site in a real browser | `e2e/` |
| Prometheus, Grafana | Metrics and dashboard for the API, the server, the pods and Jenkins | `k8s/monitoring` |

**Set up a new server.** On a fresh Ubuntu 26.04 EC2 instance (8 GB memory, 30 GB disk, port 80 open):

```bash
curl -fsSL https://raw.githubusercontent.com/ahmerabbas7272-commits/DevOps-Final-Project/main/bootstrap.sh | sudo bash
```

Nothing else is done by hand. The passwords are generated on the server; show them with `sudo susms-credentials`.

| Address | Tool |
|---|---|
| `/` | The application |
| `/jenkins/` | Jenkins |
| `/sonarqube/` | SonarQube |
| `/grafana/` | Grafana |
| `/prometheus/` | Prometheus |

**Change the server configuration, or add EC2 workers.** Run the `susms-infrastructure` job in Jenkins. The worker stages need an IAM role with EC2 permissions attached to the server, and are skipped without one. The frontend and Grafana move to the workers with the next release.

The same job gives the server a fixed public address (Elastic IP) and opens ports 8080 (Jenkins), 30080 (application) and 30300 (Grafana). Run `bootstrap.sh` again after the address changes, so that Jenkins and the application know the new one.

## 1. Introduction

SUSMS is a web application for running a university's day-to-day records: students, teachers, departments, courses, attendance, fees, examinations, assignments and the timetable. Administrators, teachers and students each sign in to their own workspace.

It is a semester project built as a three-tier application. MySQL runs only inside a Docker container, so **you do not install MySQL Server or MySQL Workbench**.

## 2. Features

| Area | What it does |
|---|---|
| Sign-in | Password reset, password change, sessions that end on every device when the password changes |
| Dashboards | One each for administrators, teachers and students, with figures and charts calculated from the database |
| Students and teachers | Registration with automatic IDs, profiles, search, filters, account status |
| Departments and courses | Degree programs, teacher assignment, student enrolment |
| Attendance | Daily marking, history, percentages, trends, CSV export |
| Fees | Invoices, semester billing, part payments, receipts, balances, overdue tracking, reminders |
| Examinations | Scheduling, mark entry, grades, GPA, publishing and withdrawing results |
| Assignments | File attachments, submissions, late rules, marking and feedback |
| Timetable | Weekly calendar that refuses double-booked rooms, teachers and class groups |
| Notifications | Automatic updates, and announcements to everyone, a department or a course |
| Reports | Seven reports with date, department and course filters, and CSV export |
| Activity log | Who changed what, and when |

Fee payments are *recorded* by the administration. The system does not take online payments.

**What each role may do** (checked by the server on every request)

| | Administrator | Teacher | Student |
|---|---|---|---|
| Students, teachers, departments | Manage | View students in own courses | – |
| Courses and timetable | Manage | View own | View own |
| Attendance, examinations, assignments | All courses | Own courses | View own, submit assignments |
| Fees | Manage | – | View own |
| Reports and activity log | Yes | – | – |
| Announcements | Any audience | Own courses | Receive |

## 3. Technology Stack

| Tier | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide icons |
| Backend | Node.js 24, Express 5, TypeScript, Zod, JWT, bcrypt, Helmet |
| Database | MySQL 8.0 with Prisma ORM |
| Containers | Docker and Docker Compose; nginx serves the frontend |
| Tests | Vitest, Testing Library, Supertest |

## 4. Three-Tier Architecture

1. **Presentation** (`frontend`): the React interface, served by nginx. It also passes `/api` requests to the backend, so the browser only ever talks to one address.
2. **Application** (`backend`): the REST API. Routes → controllers → services. It holds every business rule and permission check.
3. **Data** (`mysql`): the MySQL container, with its files in a named volume.

The frontend container is not on the database network, so it cannot reach MySQL at all.

## 5. Architecture Diagram

```mermaid
flowchart LR
    B([Browser]) -->|localhost:3000| F
    subgraph web [web network]
        F[frontend<br/>nginx + React]
    end
    F -->|/api| A
    subgraph data [data network]
        A[backend<br/>Express API]
        M[migrate<br/>runs once, then exits]
        D[(mysql<br/>MySQL 8.0)]
    end
    A --> D
    M -->|migrations and seed| D
    D --- V1[[volume: mysql_data]]
    A --- V2[[volume: uploads]]
```

Start order: `mysql` becomes healthy → `migrate` finishes → `backend` becomes healthy → `frontend` starts.

## 6. Database Schema Overview

The database is `smart_university_db`. The full definition is in [schema.prisma](backend/prisma/schema.prisma).

```mermaid
erDiagram
    USER ||--o| STUDENT : "is a"
    USER ||--o| TEACHER : "is a"
    DEPARTMENT ||--o{ PROGRAM : offers
    DEPARTMENT ||--o{ COURSE : runs
    DEPARTMENT ||--o{ TEACHER : employs
    PROGRAM ||--o{ STUDENT : admits
    STUDENT }o--o{ COURSE : "enrolled in"
    TEACHER }o--o{ COURSE : teaches
    STUDENT ||--o{ ATTENDANCE : has
    COURSE ||--o{ ATTENDANCE : "taken in"
    COURSE ||--o{ EXAMINATION : has
    EXAMINATION ||--o{ EXAMINATION_RESULT : produces
    COURSE ||--o{ ASSIGNMENT : sets
    ASSIGNMENT ||--o{ SUBMISSION : receives
    STUDENT ||--o{ FEE_RECORD : owes
    FEE_RECORD ||--o{ FEE_PAYMENT : "paid by"
    COURSE ||--o{ TIMETABLE : scheduled
    USER ||--o{ NOTIFICATION : receives
```

A student's department comes from their program, so it is stored once. Records with history, such as a student with attendance or an invoice with payments, cannot be deleted. Deactivate the account instead.

## 7. Folder Structure

```text
smart-university-management-system/
├── backend/
│   ├── prisma/              schema, migrations, seed
│   ├── src/
│   │   ├── config/          environment and database client
│   │   ├── controllers/     read the request, send the response
│   │   ├── middleware/      authentication, rate limits, errors
│   │   ├── routes/          addresses and who may use them
│   │   ├── services/        business rules
│   │   ├── utils/
│   │   └── validators/      Zod schemas
│   ├── tests/
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/      buttons, tables, forms, charts
│   │   ├── contexts/        session, toasts and confirmations
│   │   ├── hooks/
│   │   ├── layouts/         sidebar, top bar, sign-in frame
│   │   ├── pages/
│   │   └── services/        API client
│   ├── tests/
│   ├── nginx.conf
│   └── Dockerfile
├── start.cmd, stop.cmd      start and stop the application
├── scripts/                 the scripts behind them, and .env creation
├── docker-compose.yml
├── docker-compose.test.yml
└── .env.example
```

## 8. Prerequisites

- Windows 10 or 11 with virtualisation enabled
- **Docker Desktop**, the only thing you have to install. Docker Engine inside WSL also works with `start.cmd` and `stop.cmd`
- About 10 GB of free disk space where Docker keeps its data

Node.js 24 is needed only if you want to run the frontend tests or develop outside Docker.

## 9. Docker Desktop Setup

1. Download Docker Desktop from <https://www.docker.com/products/docker-desktop/> and install it with the WSL 2 option.
2. Restart the computer if asked, then open Docker Desktop and wait until it says the engine is running.
3. Check it in PowerShell:

```powershell
docker --version
```

```powershell
docker compose version
```

**If drive C: is nearly full**, open Docker Desktop → Settings → Resources → Advanced and move the disk image location to another drive *before* the first build. A full drive during a build can damage Docker's disk.

## 10. Environment Configuration

Open PowerShell in the project folder and create `.env` with random passwords and a random JWT secret:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup-env.ps1
```

An existing `.env` is never changed. Do not commit this file; Git already ignores it.

| Variable | Meaning |
|---|---|
| `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` | Database name and credentials. Use letters and numbers only in `MYSQL_PASSWORD` |
| `JWT_SECRET` | Signs sessions. At least 32 characters |
| `JWT_EXPIRES_HOURS` | How long a session lasts |
| `COOKIE_SECURE` | Set to `true` when the site is served over HTTPS |
| `APP_TIMEZONE` | Decides what "today" means for attendance and fees |
| `MAX_UPLOAD_MB` | Largest file that can be uploaded |
| `SEED_DEMO_DATA` | Adds demo data to an empty database. Keep `true` for the first start, because it also creates the administrator account |
| `FRONTEND_PORT`, `APP_URL` | Address of the site. Change both together |
| `BACKEND_PORT` | Address of the API on this computer |

MySQL reads its passwords only when its volume is first created. Changing them in `.env` later does not change the database.

## 11. Docker Compose Setup

| Service | Role | Address on this computer |
|---|---|---|
| `mysql` | Database | None, reachable only by other containers |
| `migrate` | Applies migrations and seeds, then exits | None |
| `backend` | REST API | `127.0.0.1:5000` |
| `frontend` | The website | `localhost:3000` |

`migrate` showing **Exited (0)** is correct. It has finished its job.

## 12. MySQL Container Initialization

On the first start the `mysql:8.0` image creates the database and user from `.env` and stores its files in the `susms_mysql_data` volume. The health check runs a real query, so nothing else starts until the database can answer.

The data survives restarts, `docker compose down` and image rebuilds.

To open a MySQL prompt without installing anything:

```powershell
docker compose exec mysql sh -c 'MYSQL_PWD=$MYSQL_PASSWORD mysql -u $MYSQL_USER $MYSQL_DATABASE'
```

## 13. Prisma Migration

Migrations run automatically on every start, and only new ones are applied. To check their state:

```powershell
docker compose run --rm migrate npx prisma migrate status
```

To change the schema during development, start the test database, point `backend/.env` at it, edit `schema.prisma`, then create the migration:

```powershell
docker compose -f docker-compose.test.yml up -d mysql-test
```

```powershell
cd backend; npx prisma migrate dev --name describe_the_change
```

`migrate dev` needs a user that may create databases. Use `mysql://root:devroot@localhost:3307/susms_dev` as `DATABASE_URL` for this throwaway database.

## 14. Seed Data

When `SEED_DEMO_DATA=true` and the database is empty, the seed creates 1 administrator, 5 teachers, 30 students, 4 departments and 8 courses, with attendance, fees, examinations, assignments, a timetable and notifications. It never changes a database that already has users.

To go back to fresh demo data, delete the volumes (this erases everything) and start again:

```powershell
docker compose down -v
```

```powershell
docker compose up --build -d
```

## 15. Running the Application

The easiest way is `start.cmd` and `stop.cmd` (see Quick start). The `docker compose` commands in this file need Docker Desktop.

Start, and build whatever has changed:

```powershell
docker compose up --build -d
```

Open <http://localhost:3000>. The first build downloads images and takes a few minutes.

Check the containers:

```powershell
docker compose ps
```

Follow the logs (Ctrl+C stops following, not the application):

```powershell
docker compose logs -f
```

Stop. **Your data is kept:**

```powershell
docker compose down
```

Stop and **permanently delete the database and every uploaded file**. There is no undo:

```powershell
docker compose down -v
```

## 16. Demo Credentials

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@susms.edu` | `Admin@123` |
| Teacher | `teacher@susms.edu` | `Teacher@123` |
| Student | `student@susms.edu` | `Student@123` |

Other demo teachers and students use the same password as their role, for example `bilal.hashmi@susms.edu`. Change these passwords before using the system for anything real.

The system does not send email. When someone uses "Forgot your password?", administrators are notified and can issue a temporary password from the person's profile. The reset link is also written to the backend log:

```powershell
docker compose logs backend
```

## 17. Testing Commands

**Backend**, against a real MySQL container that is thrown away afterwards:

```powershell
docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from backend-tests
```

```powershell
docker compose -f docker-compose.test.yml down -v
```

It covers sign-in, permissions for each role, validation, and the rules for students, attendance, fees, examinations, assignments and the timetable.

**Frontend** (needs Node.js 24):

```powershell
cd frontend; npm ci; npm test
```

It covers signing in, navigation for each role, form validation, the dashboard, attendance marking, reports and the shared components.

## 18. Common Errors and Solutions

| Problem | Solution |
|---|---|
| `docker` is not recognised | Install Docker Desktop, start it, and open a new PowerShell window |
| `localhost:3000` does not open | The application is not running, for example after a restart. Double-click `start.cmd` |
| Cannot connect to the Docker daemon | Open Docker Desktop and wait until the engine is running |
| `Create .env first, see README` | Run the command in section 10 |
| `port is already allocated` or another site opens | Another program uses the port. In `.env`, change `FRONTEND_PORT` and the port in `APP_URL` (or `BACKEND_PORT`), then start again |
| `Access denied for user` | `.env` was recreated after the database. Restore the old `.env`, or run `docker compose down -v` to start over, which erases the data |
| `migrate` did not finish | Read the reason with `docker compose logs migrate` |
| `no space left on device` or `read-only file system` | The drive with Docker's data is full. Free some space or move the disk image (section 9), restart Docker Desktop, run `docker builder prune -af`, and build again |
| `Too many attempts` when signing in | Wait 15 minutes, or run `docker compose restart backend` |
| Signed out straight away | `COOKIE_SECURE=true` works only over HTTPS. Use `false` on localhost |
| Running scripts is disabled | Use the full command in section 10, including `-ExecutionPolicy Bypass` |
