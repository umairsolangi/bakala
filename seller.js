/**
 * Bakala Express — Dedicated Seller Panel (Separate Window)
 * Syncs live with Customer App (index.html) and Rider App (rider.html) via localStorage.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'bakala_express_pilot_state_v3';
  const SESSION_KEY = 'bakala_express_seller_session_v1';
  const DEMO_PIN = '1234';

  const ui = {
    activeTab: 'incoming', // 'incoming' | 'history' | 'inventory'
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

  function formatRelativeTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const mins = Math.round((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    return d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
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
    setTimeout(remove, 3500);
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

  function writeAppState(nextState) {
    const serialized = JSON.stringify(nextState);
    ui.lastSnapshot = serialized;
    window.localStorage.setItem(STORAGE_KEY, serialized);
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

  function getStatusLabel(status) {
    const map = {
      pending: { label: 'New Order — Needs Confirmation', cls: 'status-badge--pending' },
      confirmed_by_seller: { label: 'Confirmed — Start Packing', cls: 'status-badge--active' },
      preparing: { label: 'Packing Order', cls: 'status-badge--active' },
      ready_for_pickup: { label: 'Ready for Rider Pickup', cls: 'status-badge--open' },
      picked_up: { label: 'Rider Picked Up (En Route)', cls: 'status-badge--active' },
      delivered: { label: 'Delivered', cls: 'status-badge--delivered' },
      cancelled: { label: 'Cancelled', cls: 'status-badge--cancelled' }
    };
    return map[status] || { label: status, cls: 'status-badge--closed' };
  }

  function renderHeader(session, appState) {
    const actions = document.getElementById('seller-header-actions');
    if (!actions) return;

    if (!session) {
      actions.innerHTML = `
        <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer App ↗</a>
        <a href="rider.html" target="_blank" rel="noopener" class="portal-link portal-link--rider">Rider App ↗</a>
      `;
      return;
    }

    const shop = session.shopId !== 'ALL' && appState
      ? appState.shops.find((s) => s.id === session.shopId)
      : null;

    const toggleHtml = shop
      ? `
        <button type="button" class="btn btn--sm ${shop.isOpen ? 'btn--primary' : 'btn--secondary'}" data-action="toggle-shop-open">
          ${shop.isOpen ? '● Store Open' : '○ Store Closed'}
        </button>
      `
      : `<span class="status-badge status-badge--open">All 41 Shops Mode</span>`;

    actions.innerHTML = `
      ${toggleHtml}
      <button type="button" class="btn btn--ghost btn--sm" data-action="manual-refresh">↻ Refresh</button>
      <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer ↗</a>
      <a href="rider.html" target="_blank" rel="noopener" class="portal-link portal-link--rider">Rider ↗</a>
      <button type="button" class="btn btn--danger-outline btn--sm" data-action="seller-logout">Logout</button>
    `;
  }

  function renderLoginView(appState) {
    if (!appState || !Array.isArray(appState.shops)) {
      return `
        <div class="portal-login-wrap">
          <div class="portal-login-card">
            <span class="portal-login-card__badge portal-login-card__badge--seller">Seller Portal</span>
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
      `<option value="ALL">All Sector 4B Shops (Multi-Shop Manager — 41 Vendors)</option>`,
      ...appState.shops.map(
        (s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.id)} — ${escapeHtml(s.name)} (${escapeHtml(s.category)})</option>`
      )
    ].join('');

    return `
      <div class="portal-login-wrap">
        <div class="portal-login-card">
          <span class="portal-login-card__badge portal-login-card__badge--seller">Seller Panel Login</span>
          <h1>Sign in to your Bakala</h1>
          <p class="portal-login-card__sub">
            Manage incoming Sector 4B customer orders, confirm &amp; prepare items, dispatch to riders, and update live shop stock.
          </p>

          <form id="seller-login-form" novalidate>
            <div class="form-group">
              <label for="seller-shop-select">Select Shop / Vendor ID <span class="req">*</span></label>
              <select id="seller-shop-select" name="shopId" required>
                ${optionsHtml}
              </select>
            </div>

            <div class="form-group">
              <label for="seller-pin">Seller PIN <span class="req">*</span></label>
              <input type="password" id="seller-pin" name="pin" value="" placeholder="Enter 4-digit PIN (e.g. 1234)" maxlength="8" required />
              <span class="field-error" id="seller-login-error" role="alert"></span>
            </div>

            <button type="submit" class="btn btn--primary btn--full">Login to Seller Dashboard &rarr;</button>
          </form>

          <div class="demo-creds-box">
            <strong>Pilot Demo Credentials (PIN: <code>1234</code>)</strong>
            <span class="muted">Quick sign-in as a shopkeeper or multi-shop manager:</span>
            <div class="demo-quick-row">
              <button type="button" class="btn btn--secondary btn--sm" data-action="quick-seller-login" data-shop-id="ALL">All 41 Shops</button>
              <button type="button" class="btn btn--secondary btn--sm" data-action="quick-seller-login" data-shop-id="4B-001">4B-001 Saqib</button>
              <button type="button" class="btn btn--secondary btn--sm" data-action="quick-seller-login" data-shop-id="4B-004">4B-004 Ishfaq</button>
              <button type="button" class="btn btn--secondary btn--sm" data-action="quick-seller-login" data-shop-id="4B-006">4B-006 Manzoor</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderOrderCard(order) {
    const st = getStatusLabel(order.status);
    const itemsHtml = order.items
      .map((i) => `<li>${i.qty} &times; <strong>${escapeHtml(i.name)}</strong> (${escapeHtml(i.unit)}) &mdash; ${formatMoney(i.price * i.qty)}</li>`)
      .join('');

    let actionButtons = '';
    if (order.status === 'pending') {
      actionButtons = `
        <button type="button" class="btn btn--primary btn--sm" data-action="seller-status" data-order-id="${escapeHtml(order.id)}" data-next="confirmed_by_seller">
          ✓ Confirm Order
        </button>
        <button type="button" class="btn btn--danger-outline btn--sm" data-action="seller-cancel" data-order-id="${escapeHtml(order.id)}">
          Reject / Cancel
        </button>
      `;
    } else if (order.status === 'confirmed_by_seller') {
      actionButtons = `
        <button type="button" class="btn btn--primary btn--sm" data-action="seller-status" data-order-id="${escapeHtml(order.id)}" data-next="preparing">
          📦 Start Preparing
        </button>
        <button type="button" class="btn btn--danger-outline btn--sm" data-action="seller-cancel" data-order-id="${escapeHtml(order.id)}">
          Cancel Order
        </button>
      `;
    } else if (order.status === 'preparing') {
      actionButtons = `
        <button type="button" class="btn btn--primary btn--sm" data-action="seller-status" data-order-id="${escapeHtml(order.id)}" data-next="ready_for_pickup">
          🛵 Mark Ready for Rider
        </button>
      `;
    } else if (order.status === 'ready_for_pickup') {
      actionButtons = `<span class="muted" style="font-size:12.5px;">Waiting for a Rider to accept &amp; pick up in the <strong>Rider App</strong>&hellip;</span>`;
    } else if (order.status === 'picked_up') {
      actionButtons = `<span class="muted" style="font-size:12.5px;">Picked up by <strong>${escapeHtml(order.riderName || 'Rider')}</strong> &mdash; en route to customer.</span>`;
    }

    return `
      <article class="order-card ${order.status === 'pending' ? 'order-card--highlight' : ''}">
        <div class="order-card__head">
          <div>
            <span class="order-id">${escapeHtml(order.id)} &middot; ${escapeHtml(formatRelativeTime(order.createdAt))}</span>
            <h2 class="order-card__shop">${escapeHtml(order.shopName)} <span class="muted" style="font-size:13px;font-weight:500;">(${escapeHtml(order.shopId)})</span></h2>
          </div>
          <span class="status-badge ${st.cls}">${escapeHtml(st.label)}</span>
        </div>

        <div class="order-meta-grid" style="margin-top:12px;">
          <div><span>Customer</span><strong>${escapeHtml(order.customerName)}</strong> &middot; ${escapeHtml(order.phone)}</div>
          <div><span>Delivery Address</span>${escapeHtml(order.address)}</div>
          <div><span>COD Payable</span><strong>${formatMoney(order.total)}</strong>${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ''}</div>
        </div>

        ${order.note ? `<div class="inline-alert inline-alert--warn" style="margin:0 0 10px;"><span><strong>Customer Note:</strong> ${escapeHtml(order.note)}</span></div>` : ''}

        <div class="order-items-mini">
          <ul>${itemsHtml}</ul>
        </div>

        ${actionButtons ? `<div class="pilot-sim-bar"><div class="pilot-sim-bar__group">${actionButtons}</div></div>` : ''}
      </article>
    `;
  }

  function renderDashboardView(session, appState) {
    const isAll = session.shopId === 'ALL';
    const currentShop = !isAll ? appState.shops.find((s) => s.id === session.shopId) : null;
    const scopedOrders = isAll
      ? appState.orders
      : appState.orders.filter((o) => o.shopId === session.shopId);

    const activeOrders = scopedOrders.filter((o) => !['delivered', 'cancelled'].includes(o.status));
    const historyOrders = scopedOrders.filter((o) => ['delivered', 'cancelled'].includes(o.status));

    const pendingCount = scopedOrders.filter((o) => o.status === 'pending').length;
    const packingCount = scopedOrders.filter((o) => ['confirmed_by_seller', 'preparing'].includes(o.status)).length;
    const readyCount = scopedOrders.filter((o) => o.status === 'ready_for_pickup').length;
    const revenue = scopedOrders
      .filter((o) => o.status === 'delivered')
      .reduce((sum, o) => sum + Number(o.subtotal || o.total || 0), 0);

    let tabBodyHtml = '';
    if (ui.activeTab === 'incoming') {
      tabBodyHtml =
        activeOrders.length === 0
          ? `
            <div class="empty-state">
              <h2>No incoming or active orders</h2>
              <p>Place an order from the Customer App (<a href="index.html" target="_blank" rel="noopener">index.html</a>) and it will appear here automatically.</p>
            </div>
          `
          : `<div class="order-stack">${activeOrders.map(renderOrderCard).join('')}</div>`;
    } else if (ui.activeTab === 'history') {
      tabBodyHtml =
        historyOrders.length === 0
          ? `<div class="empty-state"><h2>No past orders yet</h2><p>Delivered and cancelled orders will appear here.</p></div>`
          : `<div class="order-stack">${historyOrders.map(renderOrderCard).join('')}</div>`;
    } else {
      const shopsToShow = isAll ? appState.shops : currentShop ? [currentShop] : [];
      const rows = shopsToShow
        .map((shop) => {
          const items = shop.products
            .map(
              (p) => `
                <div class="inventory-row">
                  <div class="inventory-row__left">
                    <img class="inventory-row__img" src="${escapeHtml(p.imageUrl || '')}" alt="${escapeHtml(p.name)}" loading="lazy" referrerpolicy="no-referrer" />
                    <div>
                      <div style="font-weight:700;font-size:14px;">${escapeHtml(p.name)}</div>
                      <div class="muted" style="font-size:12px;">${escapeHtml(shop.name)} &middot; ${escapeHtml(p.unit)} &middot; <strong>${formatMoney(p.price)}</strong></div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span class="stock-note ${p.stock <= 0 ? 'stock-note--out' : p.stock <= 4 ? 'stock-note--low' : ''}">Stock: ${p.stock}</span>
                    <div class="qty-stepper">
                      <button type="button" data-action="adj-stock" data-shop-id="${escapeHtml(shop.id)}" data-product-id="${escapeHtml(p.id)}" data-delta="-1" ${p.stock <= 0 ? 'disabled' : ''}>&minus;</button>
                      <span>${p.stock}</span>
                      <button type="button" data-action="adj-stock" data-shop-id="${escapeHtml(shop.id)}" data-product-id="${escapeHtml(p.id)}" data-delta="1">+</button>
                    </div>
                  </div>
                </div>
              `
            )
            .join('');
          return items;
        })
        .join('');

      tabBodyHtml = `<div class="order-stack">${rows}</div>`;
    }

    return `
      <div class="section-head">
        <div>
          <span class="muted" style="font-size:12.5px;">Logged in as Seller &middot; ${escapeHtml(session.shopId)}</span>
          <h1 style="margin:2px 0 0;font-size:23px;">${escapeHtml(session.shopName)}</h1>
        </div>
        <span class="muted" style="font-size:12.5px;">Auto-syncing live with Customer &amp; Rider windows</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-card--warn">
          <div class="kpi-card__label">Pending Approval</div>
          <div class="kpi-card__value">${pendingCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Confirmed / Packing</div>
          <div class="kpi-card__value">${packingCount}</div>
        </div>
        <div class="kpi-card kpi-card--accent">
          <div class="kpi-card__label">Ready for Rider</div>
          <div class="kpi-card__value">${readyCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Delivered Sales</div>
          <div class="kpi-card__value">${formatMoney(revenue)}</div>
        </div>
      </div>

      <div class="tabs-bar" role="tablist">
        <button type="button" class="filter-chip ${ui.activeTab === 'incoming' ? 'is-active' : ''}" data-action="seller-tab" data-tab="incoming">
          Incoming &amp; Active (${activeOrders.length})
        </button>
        <button type="button" class="filter-chip ${ui.activeTab === 'history' ? 'is-active' : ''}" data-action="seller-tab" data-tab="history">
          Order History (${historyOrders.length})
        </button>
        <button type="button" class="filter-chip ${ui.activeTab === 'inventory' ? 'is-active' : ''}" data-action="seller-tab" data-tab="inventory">
          Shop Inventory
        </button>
      </div>

      ${tabBodyHtml}
    `;
  }

  function render() {
    const root = document.getElementById('seller-root');
    const appState = readAppState();
    const session = getSession();
    renderHeader(session, appState);

    if (!session || !appState) {
      root.innerHTML = renderLoginView(appState);
      bindLoginForm(appState);
      return;
    }

    root.innerHTML = renderDashboardView(session, appState);
  }

  function loginAsShop(shopId, appState) {
    if (!appState) return;
    if (shopId === 'ALL') {
      setSession({ shopId: 'ALL', shopName: 'All Sector 4B Shops (Admin View)' });
    } else {
      const shop = appState.shops.find((s) => s.id === shopId);
      if (!shop) return;
      setSession({ shopId: shop.id, shopName: shop.name });
    }
    showToast('Signed in to Seller Panel.');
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

      if (pin !== DEMO_PIN) {
        errEl.textContent = 'Invalid PIN. Use demo PIN 1234.';
        return;
      }
      errEl.textContent = '';
      loginAsShop(shopId, appState);
    });
  }

  function updateOrderStatus(orderId, nextStatus) {
    const appState = readAppState();
    if (!appState) return;
    const order = appState.orders.find((o) => o.id === orderId);
    if (!order) return;

    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();
    if (nextStatus === 'confirmed_by_seller') {
      order.riderName = 'Seller confirmed • Packing soon';
    } else if (nextStatus === 'preparing') {
      order.riderName = 'Shopkeeper packing order';
    } else if (nextStatus === 'ready_for_pickup') {
      order.riderName = 'Waiting for Rider pickup';
    }
    writeAppState(appState);
    showToast(`Order ${order.id} updated to ${nextStatus.replace(/_/g, ' ')}.`);
    render();
  }

  function cancelOrderAsSeller(orderId) {
    const appState = readAppState();
    if (!appState) return;
    const order = appState.orders.find((o) => o.id === orderId);
    if (!order) return;

    order.status = 'cancelled';
    order.updatedAt = new Date().toISOString();
    const shop = appState.shops.find((s) => s.id === order.shopId);
    if (shop) {
      order.items.forEach((item) => {
        const prod = shop.products.find((p) => p.id === item.productId);
        if (prod) prod.stock += item.qty;
      });
    }
    writeAppState(appState);
    showToast(`Order ${order.id} cancelled and stock restored.`, 'warn');
    render();
  }

  function adjustStock(shopId, productId, delta) {
    const appState = readAppState();
    if (!appState) return;
    const shop = appState.shops.find((s) => s.id === shopId);
    if (!shop) return;
    const prod = shop.products.find((p) => p.id === productId);
    if (!prod) return;
    prod.stock = Math.max(0, prod.stock + Number(delta));
    writeAppState(appState);
    render();
  }

  function toggleShopOpen() {
    const session = getSession();
    const appState = readAppState();
    if (!session || session.shopId === 'ALL' || !appState) return;
    const shop = appState.shops.find((s) => s.id === session.shopId);
    if (!shop) return;
    shop.isOpen = !shop.isOpen;
    writeAppState(appState);
    showToast(`${shop.name} is now ${shop.isOpen ? 'OPEN' : 'CLOSED'} for customer orders.`);
    render();
  }

  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    if (action === 'quick-seller-login') {
      loginAsShop(target.getAttribute('data-shop-id'), readAppState());
    } else if (action === 'seller-logout') {
      setSession(null);
      showToast('Logged out of Seller Panel.', 'warn');
      render();
    } else if (action === 'seller-tab') {
      ui.activeTab = target.getAttribute('data-tab');
      render();
    } else if (action === 'seller-status') {
      updateOrderStatus(target.getAttribute('data-order-id'), target.getAttribute('data-next'));
    } else if (action === 'seller-cancel') {
      cancelOrderAsSeller(target.getAttribute('data-order-id'));
    } else if (action === 'adj-stock') {
      adjustStock(target.getAttribute('data-shop-id'), target.getAttribute('data-product-id'), target.getAttribute('data-delta'));
    } else if (action === 'toggle-shop-open') {
      toggleShopOpen();
    } else if (action === 'manual-refresh') {
      render();
      showToast('Synced latest orders.');
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) render();
  });

  // Fallback polling for file:/// sessions where storage events may not fire across tabs
  setInterval(() => {
    if (!getSession()) return;
    try {
      const latest = window.localStorage.getItem(STORAGE_KEY) || '';
      if (latest && latest !== ui.lastSnapshot) {
        render();
      }
    } catch {}
  }, 2000);

  document.addEventListener('DOMContentLoaded', render);
})();
