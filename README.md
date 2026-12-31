<div align="center">

# 🛒 QuickBazaar

**A multi-role local commerce and delivery platform for customers, shop owners, delivery partners and admins.**

[Features](#-features) • [Tech Stack](#-tech-stack) • [Getting Started](#-getting-started) • [Environment](#-environment-variables) • [Roadmap](#-roadmap)

</div>

---

## ✨ Features

| Role | What they can do |
|---|---|
| 🧑 **Customer** | Browse shops and products, search, manage cart and addresses, checkout with Razorpay, track deliveries, view refunds and notifications |
| 🏪 **Shop Owner** | Manage shops, products, inventory, business hours, holidays, delivery slots, orders and reports (CSV export) |
| 🚴 **Delivery Partner** | Handle assigned deliveries, view history, earnings and notifications |
| 🛡️ **Admin** | Manage users, shops, owners, categories, delivery partners, orders, reports and product verification |

**Highlights**

- 🤖 AI-assisted product verification using Groq vision models
- 🗺️ Live delivery maps with Leaflet, OpenStreetMap and OSRM
- 🔐 JWT in HTTP-only cookies, role-based access, rate limiting and Helmet
- 📦 Automatic delivery partner assignment

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Angular 21, TypeScript, Tailwind CSS 4, PrimeNG, Leaflet |
| Backend | Node.js, Express 5 |
| Database | MySQL |
| Services | Razorpay, Cloudinary, Groq, Nodemailer |
| Testing | Vitest, Node test runner |

## 📁 Project Structure

```text
quickbazaar/
├── backend/
│   ├── database/        # Schema and migrations
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── jobs/        # Background jobs
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── validators/
│   └── test/
└── frontend/
    └── src/app/
        ├── core/
        ├── features/    # auth, customer, admin and more
        ├── layouts/
        └── shared/
```

## 🚀 Getting Started

### Prerequisites

- Node.js 20.19+, 22.12+ or 24+
- MySQL 8

### 1. Clone

```bash
git clone https://github.com/<your-username>/quickbazaar.git
cd quickbazaar
```

### 2. Database

```bash
mysql -u root -p < backend/database/schema.sql
```

Then run the files in `backend/database/migrations/` in filename order.

### 3. Backend

```bash
cd backend
npm install
# create a .env file (see below)
npm run dev
```

Runs on `http://localhost:5000`.

### 4. Frontend

```bash
cd frontend
npm ci --legacy-peer-deps
npm start
```

Runs on `http://localhost:4200`.

## 🔑 Environment Variables

Create `backend/.env`:

```dotenv
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:4200

# Database
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=quickbazaar

# Auth
JWT_SECRET=
JWT_EXPIRES_IN=7d

# Email
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=

# Payments
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# Images
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# AI verification
GROQ_API_KEY=
GROQ_VISION_MODEL=
```

> Never commit your `.env` file.

## 🧪 Testing

```bash
cd backend && npm test
cd frontend && npm test
```

## ☁️ Deployment

Both apps include a `vercel.json`. Deploy `backend/` and `frontend/` as separate Vercel projects, then update the backend URL in `frontend/vercel.json`.

> Background jobs use in-process timers, so they need an always-running server or an external scheduler.

## 🗺️ Roadmap

- [x] Customer, Shop Owner, Delivery Partner and Admin panels
- [x] Online payments
- [x] Delivery tracking
- [x] AI product verification
- [ ] Reliable background jobs in production
- [ ] Complete database schema script
- [ ] CI pipeline

## 👨‍💻 Author

**Vedant Kerulkar**

---

<div align="center">⭐ Star this repo if you find it useful</div>