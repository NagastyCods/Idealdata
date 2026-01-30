# IdealData

A fully functional website for selling data bundles (MTN, AirtelTigo, Telecel) in Ghana. Built with **HTML**, **CSS**, **JavaScript**, and **Node.js**.

## Features

- **Browse bundles** — Filter by network (MTN, AirtelTigo, Telecel) and validity (1 day, 7 days, 30 days)
- **Shopping cart** — Add bundles, adjust quantities, remove items
- **Checkout & payment** — Enter phone, name, email; pay via **Paystack** (card or **Mobile Money / MoMo**)
- **My orders** — View your orders and status by phone number
- **Admin** — View all orders, process them, mark as pending or completed
- **REST API** — Bundles, orders, admin login, payment initialize

## Tech Stack

- **Frontend:** HTML5, CSS3, vanilla JavaScript
- **Backend:** Node.js, Express
- **Data:** JSON (`data/bundles.json`, `data/orders.json`)

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. (Optional) Create a `.env` file:

   ```
   PORT=3000
   ADMIN_PASSWORD=your-secure-admin-password
   PAYSTACK_SECRET_KEY=sk_test_xxxx
   ```

   - `ADMIN_PASSWORD`: used to log in at `/admin`. Default: `admin123`.
   - `PAYSTACK_SECRET_KEY`: from [Paystack Dashboard](https://dashboard.paystack.com). Required for real payments (card + MoMo). Use `sk_test_...` for test mode.

3. Start the server:

   ```bash
   npm start
   ```

4. Open [http://localhost:3000](http://localhost:3000).  
   - **Store:** `/`  
   - **My orders:** `/orders`  
   - **Admin:** `/admin`

## API

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/bundles` | List bundles. Query: `?carrier=MTN`, `?validity=7 days` |
| GET | `/api/carriers` | List carriers |
| POST | `/api/order` | Create order. Body: `{ items, phone, name?, email? }` |
| GET | `/api/orders?phone=0XXXXXXXXX` | User orders (by phone) |
| GET | `/api/orders` | All orders (admin only; `Authorization: Bearer <token>`) |
| PATCH | `/api/orders/:id` | Update order status (admin only) |
| POST | `/api/admin/login` | Admin login. Body: `{ password }` → `{ token }` |
| POST | `/api/payment/initialize` | Start Paystack payment. Body: `{ orderId, email?, amount }` |

## Project structure

```
Idealdata/
├── data/
│   ├── bundles.json
│   └── orders.json
├── public/
│   ├── index.html
│   ├── orders.html
│   ├── admin.html
│   ├── css/
│   │   ├── style.css
│   │   ├── orders.css
│   │   └── admin.css
│   └── js/
│       ├── app.js
│       ├── orders.js
│       └── admin.js
├── server.js
├── package.json
└── README.md
```

## License

MIT
