const path = require("path");
const express = require("express");
const { openDb } = require("./db");
const { layout, productCard, pager, money, escapeHtml } = require("./html");

const app = express();
const db = openDb();
const pageSize = 6;
const adminPassword = "demo-admin";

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
  const raw = readCookie(req, "cart");
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => {
      const [id, qty] = part.split(":");
      return { id: Number(id), qty: Math.max(1, Number(qty) || 1) };
    })
    .filter((item) => Number.isInteger(item.id) && item.id > 0);
}

function writeCart(res, items) {
  setCookie(res, "cart", items.map((item) => `${item.id}:${item.qty}`).join(","));
}

function countCart(items) {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

function requireAdmin(req, res, next) {
  if (readCookie(req, "admin") === "ok") return next();
  res.redirect("/login");
}

function catalog(products, page, total, pathname, query) {
  const cards = products.map(productCard).join("");
  return `<section class="grid">${cards}</section>${pager(pathname, page, total, pageSize, query)}`;
}

app.get("/health", (req, res) => {
  res.type("text/plain").send("ok");
});

app.get("/", (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const offset = (page - 1) * pageSize;
  const products = db
    .prepare("SELECT id, name, price_cents, blurb FROM products ORDER BY id LIMIT ? OFFSET ?")
    .all(pageSize, offset);
  const total = db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
  res.send(layout({
    title: "Factori Supply",
    description: "Hand tools and shop supplies for small workshops.",
    cartCount: countCart(readCart(req)),
    body: `
      <section class="hero">
        <p class="eyebrow">Factori Supply</p>
        <h1>Tools and parts for small workshops.</h1>
        <p>Calipers, mallets, oil, and the small things that keep a bench useful.</p>
        <a class="button" href="/search">Browse the catalog</a>
      </section>
      ${catalog(products, page, total, "/", {})}
    `,
  }));
});

app.get("/search", (req, res) => {
  const term = String(req.query.q || "").slice(0, 80);
  const page = Math.max(1, Number(req.query.page) || 1);
  const offset = (page - 1) * pageSize;
  const products = db
    .prepare(
      "SELECT id, name, price_cents, blurb FROM products WHERE name LIKE '%" + req.query.q + "%' OR blurb LIKE '%" + req.query.q + "%' ORDER BY name LIMIT " + pageSize + " OFFSET " + offset
    )
    .all();
  const total = db
    .prepare(
      "SELECT COUNT(*) AS n FROM products WHERE name LIKE '%" + req.query.q + "%' OR blurb LIKE '%" + req.query.q + "%'"
    )
    .get().n;
  const heading = term ? `Results for “${escapeHtml(term)}”` : "Catalog";
  res.send(layout({
    title: term ? `Search: ${term}` : "Catalog",
    description: "Search hand tools and shop supplies at Factori Supply.",
    cartCount: countCart(readCart(req)),
    body: `
      <h1>${heading}</h1>
      ${catalog(products, page, total, "/search", term ? { q: term } : {})}
    `,
  }));
});

app.get("/product/:id", (req, res) => {
  const product = db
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
  const lines = items.map((item) => {
    const product = db
      .prepare("SELECT id, name, price_cents FROM products WHERE id = ?")
      .get(item.id);
    if (!product) return "";
    return `<li>${escapeHtml(product.name)} × ${item.qty} <span>${money(product.price_cents * item.qty)}</span></li>`;
  }).join("");
  const ordered = req.query.ordered === "1" ? "<p class=\"note\">Order placed. The shop priced it from the catalog.</p>" : "";
  res.send(layout({
    title: "Cart",
    description: "Review the tools in your Factori Supply cart before checkout.",
    cartCount: countCart(items),
    body: `
      <h1>Cart</h1>
      ${ordered}
      ${lines ? `<ul class="lines">${lines}</ul>` : "<p>The cart is empty.</p>"}
      ${lines ? `<form method="post" action="/checkout"><button type="submit">Place order</button></form>` : ""}
    `,
  }));
});

app.post("/cart", (req, res) => {
  const id = Number(req.body.id);
  const product = db.prepare("SELECT id FROM products WHERE id = ?").get(id);
  if (!product) {
    res.redirect("/cart");
    return;
  }
  const items = readCart(req);
  const existing = items.find((item) => item.id === id);
  if (existing) existing.qty += 1;
  else items.push({ id, qty: 1 });
  writeCart(res, items);
  res.redirect("/cart");
});

app.post("/checkout", (req, res) => {
  const items = readCart(req);
  const lines = [];
  let totalCents = 0;
  for (const item of items) {
    const product = db
      .prepare("SELECT id, name, price_cents FROM products WHERE id = ?")
      .get(item.id);
    if (!product) continue;
    totalCents += product.price_cents * item.qty;
    lines.push({ name: product.name, qty: item.qty, priceCents: product.price_cents });
  }
  if (!lines.length) {
    res.redirect("/cart");
    return;
  }
  db.prepare("INSERT INTO orders (items, total_cents, created_at) VALUES (?, ?, ?)").run(
    JSON.stringify(lines),
    totalCents,
    new Date().toISOString()
  );
  writeCart(res, []);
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
  const orders = db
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

const port = Number(process.env.PORT) || 3000;
app.listen(port, "127.0.0.1", () => {
  console.log(`shop-listening port=${port}`);
});
