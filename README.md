# FeeFlow — Student Fee Management Portal

Enterprise-grade frontend UI for a Student Fee Management Portal designed to scale for **200,000+ students**.

## Tech Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4
- ShadCN-style UI components (Radix UI)
- React Router v7
- React Hook Form
- Recharts
- Framer Motion
- Lucide Icons

## Features

### Public
- Login page with SDM ID + Passport Number (UI only)

### Student Portal
- Dashboard with KPI cards, charts, activities, dues, announcements
- Profile, Fee Details, Payment History, Notifications, Settings

### Admin Portal
- Dashboard, Student Management (220+ dummy records), Add/Edit Student (multi-step form)
- Fee Update, University Management, Session Management, Reports

### Super Admin Portal
- Management Dashboard, Advanced Analytics, All Students, Admins, Reports

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

## Demo Login

| Role | SDM ID Hint | Portal |
|------|-------------|--------|
| Student | Any ID (e.g. `SDM2024001`) | `/student` |
| Admin | ID containing `admin` | `/admin` |
| Super Admin | ID containing `super` | `/super-admin` |

Password can be anything — no authentication is implemented.

## Project Structure

```
src/
├── components/     # UI, layout, charts, forms, common
├── pages/          # Route pages by role
├── layouts/        # Dashboard layout
├── routes/         # React Router config
├── context/        # Theme & app state
├── data/           # Dummy data generators
├── constants/      # App constants & nav config
├── types/          # TypeScript types
└── utils/          # Helpers
```

## License

Proprietary. See [`LICENSE`](./LICENSE) and [`docs/UFMP-Software-License-Agreement.md`](./docs/UFMP-Software-License-Agreement.md). The Software is not open source. A signed license grants the operator complete authority to host, modify, and run UFMP for their own business after handover.

## Notes

This is **frontend UI only**. No backend, database, authentication, APIs, or business logic is implemented. All data is mock/dummy data for demonstration purposes.
