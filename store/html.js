function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(cents) {
  return `$${(cents / 100).toFixed(2)}`;
}

function layout({ title, description, cartCount, body, extraHead = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="icon" href="/images/product.svg">
  <link rel="stylesheet" href="/css/shop.css">
  ${extraHead}
</head>
<body>
  <header class="site-header">
    <a class="brand" href="/">Factori Supply</a>
    <form class="search" method="get" action="/search">
      <label class="sr" for="q">Search</label>
      <input id="q" name="q" type="search" placeholder="Search tools">
      <button type="submit">Search</button>
    </form>
    <nav>
      <a href="/cart">Cart (${cartCount})</a>
      <a href="/admin/orders">Orders</a>
    </nav>
  </header>
  <main>${body}</main>
  <script src="/js/cart.js" defer></script>
</body>
</html>`;
}

function productCard(product) {
  return `<article class="card">
    <img src="/images/product.svg" alt="" width="64" height="64">
    <h2><a href="/product/${product.id}">${escapeHtml(product.name)}</a></h2>
    <p>${escapeHtml(product.blurb)}</p>
    <p class="price">${money(product.price_cents)}</p>
    <form method="post" action="/cart">
      <input type="hidden" name="id" value="${product.id}">
      <button type="submit">Add to cart</button>
    </form>
  </article>`;
}

function pager(pathname, page, total, pageSize, query) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return "";
  const links = [];
  for (let i = 1; i <= pages; i += 1) {
    const params = new URLSearchParams(query);
    params.set("page", String(i));
    const href = `${pathname}?${params.toString()}`;
    links.push(i === page ? `<strong>${i}</strong>` : `<a href="${escapeHtml(href)}">${i}</a>`);
  }
  return `<nav class="pager" aria-label="Pages">${links.join(" ")}</nav>`;
}

module.exports = { escapeHtml, money, layout, productCard, pager };
