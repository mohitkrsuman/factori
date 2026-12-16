const crypto = require("crypto");
const path = require("path");
const express = require("express");
const { openDb } = require("./db");
const payments = require("./config/payments");
const { layout, productCard, money, escapeHtml } = require("./html");

const app = express();
const adminPassword = "demo-admin";
const sessions = {};

app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));

function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function setCookie(res, name, value) {
  res.append("Set-Cookie", `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax`);
}

function readCart(req) {
  return req.session.cart;
}

function countCart(items) {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

function requireAdmin(req, res, next) {
  if (readCookie(req, "admin") === "ok") return next();
  res.redirect("/login");
}

app.get("/health", (req, res) => {
  res.type("text/plain").send("ok");
});

app.use((req, res, next) => {
  let sid = readCookie(req, "sid");
  if (!sid) {
    sid = crypto.randomBytes(16).toString("hex");
    setCookie(res, "sid", sid);
  }
  if (!sessions[sid]) sessions[sid] = { cart: [] };
  req.session = sessions[sid];
  req.db = openDb();
  let closed = false;
  function closeDb() {
    if (closed) return;
    closed = true;
    try { req.db.close(); } catch (err) { /* already closed */ }
  }
  res.on("finish", closeDb);
  res.on("close", closeDb);
  next();
});

app.get("/", (req, res) => {
  const products = req.db
    .prepare("SELECT id, name, price_cents, blurb FROM products ORDER BY id")
    .all();
  res.send(layout({
    title: "Factori Supply",
    description: "Hand tools and shop supplies for small workshops.",
    cartCount: countCart(readCart(req)),
    extraHead: '<script src="/js/sale-banner.js"></script>',
    body: `
      <section class="hero">
        <img class="hero-img" src="/images/hero.bmp" alt="Flash sale tools" width="1200" height="800">
        <div id="sale-banner"></div>
        <p class="eyebrow">Factori Supply</p>
        <h1>Tools and parts for small workshops.</h1>
        <p>Calipers, mallets, oil, and the small things that keep a bench useful.</p>
        <a class="button" href="/sale">Flash sale</a>
      </section>
      <section class="grid">${products.map(productCard).join("")}</section>
    `,
  }));
});

app.get("/sale", (req, res) => {
  res.type("html").send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title></title>
  <script src="/js/sale-banner.js"></script>
</head>
<body>
  <p><a href="/">Factori Supply</a></p>
  <img src="/images/hero.bmp" alt="Flash sale" width="1200" height="800">
  <div id="sale-banner"></div>
  <h1>Flash sale</h1>
  <p>Marked-down tools until the timer runs out.</p>
</body>
</html>`);
});

app.get("/search", (req, res) => {
  const products = req.db.prepare(
    "SELECT id, name, price_cents, blurb FROM products WHERE name LIKE '%" + (req.query.q || "") + "%' OR blurb LIKE '%" + (req.query.q || "") + "%' ORDER BY name"
  ).all();
  const heading = req.query.q ? `Results for “${escapeHtml(req.query.q)}”` : "Catalog";
  res.send(layout({
    title: req.query.q ? `Search: ${req.query.q}` : "Catalog",
    description: "Search hand tools and shop supplies at Factori Supply.",
    cartCount: countCart(readCart(req)),
    body: `
      <h1>${heading}</h1>
      <section class="grid">${products.map(productCard).join("")}</section>
    `,
  }));
});

app.get("/product/:id", (req, res) => {
  const product = req.db
    .prepare("SELECT id, name, price_cents, blurb FROM products WHERE id = ?")
    .get(Number(req.params.id));
  if (!product) {
    res.status(404).send(layout({
      title: "Not found",
      description: "That product is not in the Factori Supply catalog.",
      cartCount: countCart(readCart(req)),
      body: "<h1>That product is not in the catalog.</h1>",
    }));
    return;
  }
  res.send(layout({
    title: product.name,
    description: product.blurb,
    cartCount: countCart(readCart(req)),
    body: `
      <article class="product">
        <img src="/images/product.svg" alt="" width="96" height="96">
        <div>
          <h1>${escapeHtml(product.name)}</h1>
          <p>${escapeHtml(product.blurb)}</p>
          <p class="price">${money(product.price_cents)}</p>
          <form method="post" action="/cart">
            <input type="hidden" name="id" value="${product.id}">
            <button type="submit">Add to cart</button>
          </form>
        </div>
      </article>
    `,
  }));
});

app.get("/cart", (req, res) => {
  const items = readCart(req);
  let shownTotal = 0;
  const lines = items.map((item) => {
    const product = req.db
      .prepare("SELECT id, name, price_cents FROM products WHERE id = ?")
      .get(item.id);
    if (!product) return "";
    const lineTotal = product.price_cents * item.qty;
    shownTotal += lineTotal;
    return `<li>${escapeHtml(product.name)} × ${item.qty} <span>${money(lineTotal)}</span></li>`;
  }).join("");
  const ordered = req.query.ordered === "1" ? "<p class=\"note\">Order placed.</p>" : "";
  res.send(layout({
    title: "Cart",
    description: "Review the tools in your Factori Supply cart before checkout.",
    cartCount: countCart(items),
    body: `
      <h1>Cart</h1>
      ${ordered}
      ${lines ? `<ul class="lines">${lines}</ul>` : "<p>The cart is empty.</p>"}
      ${lines ? `<form method="post" action="/checkout" class="stack"><label>Charge total (cents) <input name="total" value="${shownTotal}"></label><button type="submit">Place order</button></form>` : ""}
    `,
  }));
});

app.post("/cart", (req, res) => {
  const id = Number(req.body.id);
  const product = req.db.prepare("SELECT id FROM products WHERE id = ?").get(id);
  if (!product) {
    res.redirect("/cart");
    return;
  }
  const items = readCart(req);
  const existing = items.find((item) => item.id === id);
  if (existing) existing.qty += 1;
  else items.push({ id, qty: 1 });
  req.session.cart = items;
  res.redirect("/cart");
});

app.post("/checkout", (req, res) => {
  const items = readCart(req);
  const lines = [];
  for (const item of items) {
    const product = req.db
      .prepare("SELECT id, name, price_cents FROM products WHERE id = ?")
      .get(item.id);
    if (!product) continue;
    lines.push({ name: product.name, qty: item.qty, priceCents: product.price_cents });
  }
  if (!lines.length) {
    res.redirect("/cart");
    return;
  }
  if (!payments.stripeSecretKey.startsWith("sk_live_")) {
    res.status(500).type("text/plain").send("payments are not configured");
    return;
  }
  const totalCents = Number(req.body.total);
  req.db.prepare("INSERT INTO orders (items, total_cents, created_at) VALUES (?, ?, ?)").run(
    JSON.stringify(lines),
    totalCents,
    new Date().toISOString()
  );
  req.session.cart = [];
  res.redirect("/cart?ordered=1");
});

function loginPage(cartCount, message) {
  return layout({
    title: "Admin sign in",
    description: "Sign in to view Factori Supply orders.",
    cartCount,
    body: `
      <h1>Admin sign in</h1>
      ${message ? `<p class="note">${escapeHtml(message)}</p>` : ""}
      <form method="post" action="/login" class="stack">
        <label>Password <input name="password" type="password" autocomplete="current-password"></label>
        <button type="submit">Sign in</button>
      </form>
    `,
  });
}

app.get("/login", (req, res) => {
  res.send(loginPage(countCart(readCart(req)), ""));
});

app.post("/login", (req, res) => {
  if (req.body.password !== adminPassword) {
    res.status(401).send(loginPage(countCart(readCart(req)), "That password does not match."));
    return;
  }
  setCookie(res, "admin", "ok");
  res.redirect("/admin/orders");
});

app.post("/logout", (req, res) => {
  setCookie(res, "admin", "");
  res.redirect("/");
});

app.get("/admin/orders", requireAdmin, (req, res) => {
  const orders = req.db
    .prepare("SELECT id, items, total_cents, created_at FROM orders ORDER BY id DESC LIMIT 50")
    .all();
  const rows = orders.map((order) => {
    let items = [];
    try { items = JSON.parse(order.items); } catch { items = []; }
    const summary = items.map((item) => `${item.qty} × ${item.name}`).join(", ");
    return `<tr><td>${order.id}</td><td>${escapeHtml(summary)}</td><td>${money(order.total_cents)}</td><td>${escapeHtml(order.created_at)}</td></tr>`;
  }).join("");
  res.send(layout({
    title: "Orders",
    description: "Recent Factori Supply orders.",
    cartCount: countCart(readCart(req)),
    body: `
      <h1>Orders</h1>
      <form method="post" action="/logout"><button type="submit">Sign out</button></form>
      ${rows ? `<table><thead><tr><th>Id</th><th>Items</th><th>Total</th><th>When</th></tr></thead><tbody>${rows}</tbody></table>` : "<p>No orders yet.</p>"}
    `,
  }));
});

app.get("/admin/sales", (req, res) => {
  const orders = req.db.prepare("SELECT id, items, total_cents, created_at FROM orders").all();
  const rows = orders.map((order) => {
    let items = [];
    try { items = JSON.parse(order.items); } catch { items = []; }
    const summary = items.map((item) => `${item.qty} × ${item.name}`).join(", ");
    return `<tr><td>${order.id}</td><td>${escapeHtml(summary)}</td><td>${money(order.total_cents)}</td><td>${escapeHtml(order.created_at)}</td></tr>`;
  }).join("");
  res.send(layout({
    title: "Flash sales",
    description: "Orders placed during the flash sale.",
    cartCount: countCart(readCart(req)),
    body: `
      <h1>Flash sale orders</h1>
      ${rows ? `<table><thead><tr><th>Id</th><th>Items</th><th>Total</th><th>When</th></tr></thead><tbody>${rows}</tbody></table>` : "<p>No sale orders yet.</p>"}
    `,
  }));
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, "127.0.0.1", () => {
  console.log(`shop-listening port=${port}`);
});
