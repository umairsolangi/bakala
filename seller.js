/**
 * Bakala Express — Pilot Seller Monitor (Single Admin Account, Read-Only)
 * - Uses a single Pilot Admin login (no individual seller accounts during pilot).
 * - Displays ONLY active orders with a live 1-second elapsed timer since order placement.
 * - Read-only: no controls to update, cancel, or complete orders (Rider handles all updates).
 * - Automatically syncs in real time whenever the Rider updates order status.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'bakala_express_pilot_state_v4';
  const SESSION_KEY = 'bakala_express_pilot_admin_session_v1';
  const LOGIN_PIN = '1234';

  const ui = {
    activeTab: 'orders', // 'orders' | 'items'
    selectedShopFilter: 'ALL',
    itemSearch: '',
    lastSnapshot: ''
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    return `Rs. ${Number(amount || 0).toLocaleString('en-PK')}`;
  }

  function formatElapsed(isoString) {
    const startMs = new Date(isoString).getTime();
    if (Number.isNaN(startMs)) return '00:00';
    const totalSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  }

  function getElapsedToneClass(isoString) {
    const startMs = new Date(isoString).getTime();
    if (Number.isNaN(startMs)) return '';
    const mins = (Date.now() - startMs) / 60000;
    if (mins >= 25) return 'elapsed-timer--urgent';
    if (mins >= 12) return 'elapsed-timer--warn';
    return '';
  }

  function showToast(message, tone = 'success') {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = `toast ${tone === 'error' ? 'toast--error' : tone === 'warn' ? 'toast--warn' : ''}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" class="toast__close" aria-label="Dismiss">&times;</button>`;
    const remove = () => toast.remove();
    toast.querySelector('.toast__close').addEventListener('click', remove);
    region.appendChild(toast);
    setTimeout(remove, 3200);
  }

  function readAppState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      ui.lastSnapshot = raw;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function getSession() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setSession(session) {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  }

  function getStatusMeta(status) {
    const map = {
      pending: { label: 'Pending Rider Pickup / Confirmation', cls: 'status-badge--pending' },
      confirmed_by_seller: { label: 'Confirmed (Rider Assigned)', cls: 'status-badge--active' },
      preparing: { label: 'Preparing at Shop', cls: 'status-badge--active' },
      ready_for_pickup: { label: 'Ready for Pickup', cls: 'status-badge--open' },
      picked_up: { label: 'Picked Up — Rider On the Way', cls: 'status-badge--active' }
    };
    return map[status] || { label: status, cls: 'status-badge--closed' };
  }

  function renderHeader(session) {
    const actions = document.getElementById('seller-header-actions');
    if (!actions) return;

    if (!session) {
      actions.innerHTML = `
        <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer App ↗</a>
        <a href="rider.html" target="_blank" rel="noopener" class="portal-link portal-link--rider">Rider App ↗</a>
      `;
      return;
    }

    const badgeLabel = session.shopId === 'ALL' ? 'Pilot Admin · Read-Only' : `${session.shopId} · Read-Only`;

    actions.innerHTML = `
      <span class="status-badge status-badge--open">${escapeHtml(badgeLabel)}</span>
      <button type="button" class="btn btn--ghost btn--sm" data-action="manual-refresh">↻ Sync</button>
      <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer ↗</a>
      <a href="rider.html" target="_blank" rel="noopener" class="portal-link portal-link--rider">Rider ↗</a>
      <button type="button" class="btn btn--danger-outline btn--sm" data-action="admin-logout">Logout</button>
    `;
  }

  function renderLoginView(appState) {
    if (!appState || !Array.isArray(appState.shops)) {
      return `
        <div class="portal-login-wrap">
          <div class="portal-login-card">
            <span class="portal-login-card__badge portal-login-card__badge--seller">Seller Panel Login</span>
            <h1>Initialize Sector 4B Store Data</h1>
            <p class="portal-login-card__sub">
              Please open the Customer App once in this browser so all 41 Sector 4B shops load into shared storage, then click Refresh.
            </p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <a href="index.html" target="_blank" rel="noopener" class="btn btn--primary">Open Customer App ↗</a>
              <button type="button" class="btn btn--secondary" data-action="manual-refresh">Refresh Portal</button>
            </div>
          </div>
        </div>
      `;
    }

    const optionsHtml = [
      `<option value="ALL">Pilot Admin — All Sector 4B Shops (41 Vendors)</option>`,
      ...appState.shops.map(
        (s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.id)} — ${escapeHtml(s.name)} (${escapeHtml(s.category)})</option>`
      )
    ].join('');

    return `
      <div class="portal-login-wrap">
        <div class="portal-login-card">
          <span class="portal-login-card__badge portal-login-card__badge--seller">Seller Panel Login</span>
          <h1>Sign in to Seller Monitor</h1>
          <p class="portal-login-card__sub">
            Select your Sector 4B shop (or Pilot Admin for all shops) to monitor live active orders and elapsed timers in real time.
          </p>

          <form id="seller-login-form" novalidate>
            <div class="form-group">
              <label for="seller-shop-select">Select Shop / Admin Account <span class="req">*</span></label>
              <select id="seller-shop-select" name="shopId" required>
                ${optionsHtml}
              </select>
            </div>

            <div class="form-group">
              <label for="seller-pin">PIN Code <span class="req">*</span></label>
              <input type="password" id="seller-pin" name="pin" value="" placeholder="Enter PIN" maxlength="8" required autocomplete="current-password" />
              <span class="field-error" id="seller-login-error" role="alert"></span>
            </div>

            <button type="submit" class="btn btn--primary btn--full">Login to Seller Panel &rarr;</button>
          </form>
        </div>
      </div>
    `;
  }

  function renderActiveOrderCard(order, appState) {
    const st = getStatusMeta(order.status);
    const shop = appState && Array.isArray(appState.shops)
      ? appState.shops.find((s) => s.id === order.shopId)
      : null;

    const itemsHtml = order.items
      .map(
        (i) =>
          `<li>${i.qty} &times; <strong>${escapeHtml(i.name)}</strong> (${escapeHtml(i.unit)}) &mdash; ${formatMoney(i.price * i.qty)}</li>`
      )
      .join('');

    const elapsedStr = formatElapsed(order.createdAt);
    const toneClass = getElapsedToneClass(order.createdAt);
    const placedClock = new Date(order.createdAt).toLocaleTimeString('en-PK', {
      hour: '2-digit',
      minute: '2-digit'
    });

    return `
      <article class="order-card">
        <div class="order-card__head">
          <div>
            <span class="order-id">${escapeHtml(order.id)} &middot; Placed at ${escapeHtml(placedClock)}</span>
            <h2 class="order-card__shop">
              ${escapeHtml(order.shopName)}
              <span class="muted" style="font-size:13px;font-weight:500;">(${escapeHtml(order.shopId)}${shop ? ` &middot; ${escapeHtml(shop.category)}` : ''})</span>
            </h2>
          </div>

          <div class="seller-head-badges">
            <span class="elapsed-timer ${toneClass}" data-elapsed-since="${escapeHtml(order.createdAt)}" title="Elapsed time since order was placed">
              ⏱ <strong class="elapsed-timer__val">${escapeHtml(elapsedStr)}</strong> elapsed
            </span>
            <span class="status-badge ${st.cls}">${escapeHtml(st.label)}</span>
          </div>
        </div>

        <div class="order-meta-grid" style="margin-top:12px;">
          <div><span>Customer</span><strong>${escapeHtml(order.customerName)}</strong> &middot; ${escapeHtml(order.phone)}</div>
          <div>
            <span>Delivery Address &amp; Location</span>
            ${escapeHtml(order.address)}
            ${
              order.customerLocation && typeof order.customerLocation.lat === 'number'
                ? `<div style="margin-top:4px;font-size:11.5px;">📍 <span class="gps-coords">${escapeHtml(`${order.customerLocation.lat.toFixed(4)}, ${order.customerLocation.lng.toFixed(4)}`)}</span> <a href="https://www.google.com/maps?q=${encodeURIComponent(`${order.customerLocation.lat},${order.customerLocation.lng}`)}" target="_blank" rel="noopener">Map ↗</a></div>`
                : ''
            }
          </div>
          <div><span>COD Total</span><strong>${formatMoney(order.total)}</strong>${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ''}</div>
          <div><span>Assigned Rider</span>${escapeHtml(order.riderName || 'Awaiting Rider')}</div>
        </div>

        ${order.note ? `<div class="inline-alert inline-alert--warn" style="margin:0 0 10px;"><span><strong>Delivery Note:</strong> ${escapeHtml(order.note)}</span></div>` : ''}

        <div class="order-items-mini">
          <ul>${itemsHtml}</ul>
        </div>

        <div class="readonly-footer-note">
          <span>View-only during pilot &mdash; Status updates automatically when updated by the Rider in the <strong>Rider App</strong>.</span>
        </div>
      </article>
    `;
  }

  function renderShopItemsSection(session, appState, showSearch = false, previewLimit = 0) {
    const isAll = session.shopId === 'ALL';
    const shopsToShow = isAll
      ? appState.shops
      : appState.shops.filter((s) => s.id === session.shopId);

    const q = ui.itemSearch.trim().toLowerCase();
    const allItems = [];
    shopsToShow.forEach((shop) => {
      shop.products.forEach((product) => {
        if (
          !q ||
          product.name.toLowerCase().includes(q) ||
          (product.subCategory || '').toLowerCase().includes(q) ||
          shop.name.toLowerCase().includes(q) ||
          shop.id.toLowerCase().includes(q) ||
          shop.category.toLowerCase().includes(q)
        ) {
          allItems.push({ shop, product });
        }
      });
    });

    const displayedItems = previewLimit > 0 ? allItems.slice(0, previewLimit) : allItems;

    const searchHtml = showSearch
      ? `
        <div class="toolbar" style="margin-bottom:14px;">
          <div class="search-box">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <label class="sr-only" for="seller-item-search">Search shop items</label>
            <input
              type="text"
              id="seller-item-search"
              value="${escapeHtml(ui.itemSearch)}"
              placeholder="Search items or category${isAll ? ' or shop name' : ''}..."
              autocomplete="off"
            />
          </div>
          <span class="muted">Showing ${displayedItems.length} of ${allItems.length} item${allItems.length === 1 ? '' : 's'}</span>
        </div>
      `
      : '';

    const cardsHtml =
      displayedItems.length === 0
        ? `<div class="empty-state"><h2>No matching items found</h2><p>Try clearing your search filter.</p></div>`
        : `
          <div class="grid-products">
            ${displayedItems
              .map(({ shop, product }) => {
                const outOfStock = product.stock <= 0;
                const stockClass = outOfStock ? 'stock-note--out' : product.stock <= 4 ? 'stock-note--low' : '';
                const stockLabel = outOfStock ? 'Out of stock' : `${product.stock} in stock`;
                const photoUrl = product.imageUrl && product.imageUrl !== 'UNVERIFIED_PLACEHOLDER' ? product.imageUrl : '';
                return `
                  <article class="product-card">
                    <div class="product-card__visual">
                      ${
                        photoUrl
                          ? `<img class="product-card__img" src="${escapeHtml(photoUrl)}" alt="${escapeHtml(product.name)}" loading="lazy" referrerpolicy="no-referrer" />`
                          : `<div class="product-card__fallback">${escapeHtml(product.unit)}</div>`
                      }
                    </div>
                    <h3 class="product-card__name">${escapeHtml(product.name)}</h3>
                    <span class="product-card__unit-pill">${escapeHtml(product.unit)}</span>
                    ${isAll ? `<span class="product-card__shop-link">${escapeHtml(shop.name)} (${escapeHtml(shop.id)})</span>` : product.subCategory ? `<span class="product-card__shop-link">${escapeHtml(product.subCategory)}</span>` : ''}
                    <p class="product-card__desc">${escapeHtml(product.desc || '')}</p>
                    <div class="product-card__bottom">
                      <div class="price-block">
                        <span class="price-value">${formatMoney(product.price)}</span>
                        <span class="stock-note ${stockClass}">${stockLabel}</span>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>
        `;

    const viewAllBtn =
      previewLimit > 0 && allItems.length > previewLimit
        ? `<button type="button" class="see-more-link" data-action="seller-tab" data-tab="items">View All ${allItems.length} Items &rarr;</button>`
        : `<span class="muted" style="font-size:12.5px;">Live catalog prices &amp; stock</span>`;

    return `
      <section class="store-section" style="margin-top:26px;" aria-labelledby="seller-items-heading">
        <div class="section-head">
          <h2 id="seller-items-heading">${isAll ? 'All Sector 4B Listed Items' : `${escapeHtml(session.shopName)} — Listed Items`} (${allItems.length})</h2>
          ${viewAllBtn}
        </div>
        ${searchHtml}
        ${cardsHtml}
      </section>
    `;
  }

  function renderDashboardView(session, appState) {
    if (!appState || !Array.isArray(appState.orders)) {
      return `
        <div class="empty-state">
          <h2>Waiting for Sector 4B orders</h2>
          <p>Open the <a href="index.html" target="_blank" rel="noopener">Customer App</a> to place an order. Active orders will appear here automatically.</p>
          <button type="button" class="btn btn--secondary" data-action="manual-refresh">Refresh</button>
        </div>
      `;
    }

    const isAll = session.shopId === 'ALL';
    const scopedShops = isAll ? appState.shops : appState.shops.filter((s) => s.id === session.shopId);
    const totalListedItems = scopedShops.reduce((sum, s) => sum + (s.products ? s.products.length : 0), 0);

    // Active orders ONLY (exclude delivered and cancelled), scoped to logged-in shop or all shops for Admin
    const scopedActiveOrders = appState.orders.filter((o) => {
      if (['delivered', 'cancelled'].includes(o.status)) return false;
      return isAll ? true : o.shopId === session.shopId;
    });

    // Optional shop filter chips only when logged in as Admin (All Shops)
    const activeShopIds = isAll ? [...new Set(scopedActiveOrders.map((o) => o.shopId))] : [];
    const visibleOrders =
      isAll && ui.selectedShopFilter !== 'ALL'
        ? scopedActiveOrders.filter((o) => o.shopId === ui.selectedShopFilter)
        : scopedActiveOrders;

    const pendingCount = scopedActiveOrders.filter((o) => o.status === 'pending').length;
    const inPrepCount = scopedActiveOrders.filter((o) => ['confirmed_by_seller', 'preparing', 'ready_for_pickup'].includes(o.status)).length;
    const enRouteCount = scopedActiveOrders.filter((o) => o.status === 'picked_up').length;

    const filterChipsHtml =
      isAll && activeShopIds.length > 1
        ? `
          <div class="chip-row" role="group" aria-label="Filter active orders by seller">
            <button type="button" class="filter-chip ${ui.selectedShopFilter === 'ALL' ? 'is-active' : ''}" data-action="filter-shop" data-shop-id="ALL">
              All Active Sellers (${scopedActiveOrders.length})
            </button>
            ${activeShopIds
              .map((sid) => {
                const sample = scopedActiveOrders.find((o) => o.shopId === sid);
                const cnt = scopedActiveOrders.filter((o) => o.shopId === sid).length;
                return `
                  <button type="button" class="filter-chip ${ui.selectedShopFilter === sid ? 'is-active' : ''}" data-action="filter-shop" data-shop-id="${escapeHtml(sid)}">
                    ${escapeHtml(sample ? sample.shopName : sid)} (${cnt})
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : '';

    const ordersListHtml =
      visibleOrders.length === 0
        ? `
          <div class="empty-state">
            <h2>No active orders right now</h2>
            <p>Completed orders disappear automatically once marked delivered by the Rider. New orders placed in the <a href="index.html" target="_blank" rel="noopener">Customer App</a> appear here live with an elapsed timer.</p>
          </div>
        `
        : `<div class="order-stack">${visibleOrders.map((o) => renderActiveOrderCard(o, appState)).join('')}</div>`;

    const bodyHtml =
      ui.activeTab === 'items'
        ? renderShopItemsSection(session, appState, true, 0)
        : `
          ${filterChipsHtml}
          ${ordersListHtml}
          ${!isAll ? renderShopItemsSection(session, appState, false, 8) : ''}
        `;

    return `
      <div class="section-head">
        <div>
          <span class="muted" style="font-size:12.5px;">${isAll ? 'Pilot Admin View' : `Seller Panel &middot; ${escapeHtml(session.shopId)}`} &middot; Read-Only Live Feed</span>
          <h1 style="margin:2px 0 0;font-size:23px;">${escapeHtml(session.shopName)}</h1>
        </div>
        <span class="muted" style="font-size:12.5px;">Timers &amp; Rider status updates sync automatically</span>
      </div>

      <div class="inline-alert inline-alert--info" style="margin-top:0;margin-bottom:16px;" role="status">
        <span><strong>Pilot Workflow:</strong> Sellers view active orders, elapsed wait time, and their listed items here (read-only). All order status updates are performed by the Rider in the <a href="rider.html" target="_blank" rel="noopener"><strong>Rider App</strong></a> and reflected here in real time.</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-card--accent">
          <div class="kpi-card__label">Active Orders</div>
          <div class="kpi-card__value">${scopedActiveOrders.length}</div>
        </div>
        <div class="kpi-card kpi-card--warn">
          <div class="kpi-card__label">Awaiting Rider</div>
          <div class="kpi-card__value">${pendingCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">In Shop / On the Way</div>
          <div class="kpi-card__value">${inPrepCount + enRouteCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Listed Items</div>
          <div class="kpi-card__value">${totalListedItems}</div>
        </div>
      </div>

      <div class="tabs-bar" role="tablist">
        <button type="button" class="filter-chip ${ui.activeTab === 'orders' ? 'is-active' : ''}" data-action="seller-tab" data-tab="orders">
          Active Orders (${scopedActiveOrders.length})
        </button>
        <button type="button" class="filter-chip ${ui.activeTab === 'items' ? 'is-active' : ''}" data-action="seller-tab" data-tab="items">
          ${isAll ? 'All Shop Items' : 'My Shop Items'} (${totalListedItems})
        </button>
      </div>

      ${bodyHtml}
    `;
  }

  function tickElapsedTimers() {
    document.querySelectorAll('[data-elapsed-since]').forEach((el) => {
      const iso = el.getAttribute('data-elapsed-since');
      const valEl = el.querySelector('.elapsed-timer__val');
      if (valEl) valEl.textContent = formatElapsed(iso);
      el.classList.remove('elapsed-timer--warn', 'elapsed-timer--urgent');
      const tone = getElapsedToneClass(iso);
      if (tone) el.classList.add(tone);
    });
  }

  function render() {
    const root = document.getElementById('seller-root');
    const session = getSession();
    const appState = readAppState();
    renderHeader(session);

    if (!session || !appState) {
      root.innerHTML = renderLoginView(appState);
      bindLoginForm(appState);
      return;
    }

    root.innerHTML = renderDashboardView(session, appState);
    const searchEl = document.getElementById('seller-item-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        ui.itemSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const refreshed = document.getElementById('seller-item-search');
        if (refreshed) {
          refreshed.focus();
          refreshed.setSelectionRange(pos, pos);
        }
      });
    }
  }

  function loginAsShop(shopId, appState) {
    if (!appState) return;
    if (shopId === 'ALL') {
      setSession({ role: 'pilot_admin', shopId: 'ALL', shopName: 'All Sector 4B Shops' });
    } else {
      const shop = appState.shops.find((s) => s.id === shopId);
      if (!shop) return;
      setSession({ role: 'seller', shopId: shop.id, shopName: shop.name });
    }
    showToast('Signed in to Seller Monitor.');
    render();
  }

  function bindLoginForm(appState) {
    const form = document.getElementById('seller-login-form');
    if (!form) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const shopId = document.getElementById('seller-shop-select').value;
      const pin = document.getElementById('seller-pin').value.trim();
      const errEl = document.getElementById('seller-login-error');

      if (pin !== LOGIN_PIN) {
        errEl.textContent = 'Invalid PIN code. Please try again.';
        return;
      }
      errEl.textContent = '';
      loginAsShop(shopId, appState);
    });
  }

  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    if (action === 'admin-logout') {
      setSession(null);
      ui.selectedShopFilter = 'ALL';
      ui.activeTab = 'orders';
      ui.itemSearch = '';
      showToast('Logged out of Seller Monitor.', 'warn');
      render();
    } else if (action === 'seller-tab') {
      ui.activeTab = target.getAttribute('data-tab');
      render();
    } else if (action === 'filter-shop') {
      ui.selectedShopFilter = target.getAttribute('data-shop-id');
      render();
    } else if (action === 'manual-refresh') {
      render();
      showToast('Synced latest active orders.');
    }
  });

  // Live cross-window sync when Customer places an order or Rider updates status
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) render();
  });

  // 1-second live elapsed timer tick + 2-second storage fallback check
  let pollCounter = 0;
  setInterval(() => {
    if (!getSession()) return;
    tickElapsedTimers();
    pollCounter++;
    if (pollCounter % 2 === 0) {
      try {
        const latest = window.localStorage.getItem(STORAGE_KEY) || '';
        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (latest && latest !== ui.lastSnapshot && activeTag !== 'INPUT') {
          render();
        }
      } catch {}
    }
  }, 1000);

  document.addEventListener('DOMContentLoaded', render);
})();
