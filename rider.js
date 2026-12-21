/**
 * Bakala Express — Dedicated Rider App (Separate Window)
 * Syncs live with Customer App (index.html) and Seller Panel (seller.html) via localStorage.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'bakala_express_pilot_state_v3';
  const SESSION_KEY = 'bakala_express_rider_session_v1';
  const DEMO_PIN = '1234';

  const DEMO_RIDERS = [
    { id: 'R-101', name: 'Tariq Rider', phone: '0312-4455661', vehicle: 'Honda CD-70 (KHI-4821)' },
    { id: 'R-102', name: 'Kamran Rider', phone: '0321-7788992', vehicle: 'Unique 70cc (KHI-9104)' },
    { id: 'R-103', name: 'Imran Rider', phone: '0333-9900113', vehicle: 'Super Power 70cc (KHI-3319)' }
  ];

  const ui = {
    activeTab: 'available', // 'available' | 'active' | 'completed'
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

  function renderHeader(session) {
    const actions = document.getElementById('rider-header-actions');
    if (!actions) return;

    if (!session) {
      actions.innerHTML = `
        <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer App ↗</a>
        <a href="seller.html" target="_blank" rel="noopener" class="portal-link portal-link--seller">Seller Panel ↗</a>
      `;
      return;
    }

    actions.innerHTML = `
      <button type="button" class="btn btn--sm ${session.online ? 'btn--primary' : 'btn--secondary'}" data-action="toggle-duty">
        ${session.online ? '● Online (Accepting Trips)' : '○ Offline'}
      </button>
      <button type="button" class="btn btn--ghost btn--sm" data-action="manual-refresh">↻ Refresh</button>
      <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer ↗</a>
      <a href="seller.html" target="_blank" rel="noopener" class="portal-link portal-link--seller">Seller ↗</a>
      <button type="button" class="btn btn--danger-outline btn--sm" data-action="rider-logout">Logout</button>
    `;
  }

  function renderLoginView() {
    const riderOptions = DEMO_RIDERS.map(
      (r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.id)} — ${escapeHtml(r.name)} (${escapeHtml(r.phone)})</option>`
    ).join('');

    const quickBtns = DEMO_RIDERS.map(
      (r) => `<button type="button" class="btn btn--secondary btn--sm" data-action="quick-rider-login" data-rider-id="${escapeHtml(r.id)}">${escapeHtml(r.name)}</button>`
    ).join('');

    return `
      <div class="portal-login-wrap">
        <div class="portal-login-card">
          <span class="portal-login-card__badge portal-login-card__badge--rider">Rider App Login</span>
          <h1>Sign in to start delivering</h1>
          <p class="portal-login-card__sub">
            Accept ready orders from Sector 4B shops, collect Cash on Delivery, and update customers in real time.
          </p>

          <form id="rider-login-form" novalidate>
            <div class="form-group">
              <label for="rider-select">Rider ID / Account <span class="req">*</span></label>
              <select id="rider-select" name="riderId" required>
                ${riderOptions}
              </select>
            </div>

            <div class="form-group">
              <label for="rider-pin">Rider PIN <span class="req">*</span></label>
              <input type="password" id="rider-pin" name="pin" value="" placeholder="Enter 4-digit PIN (e.g. 1234)" maxlength="8" required />
              <span class="field-error" id="rider-login-error" role="alert"></span>
            </div>

            <button type="submit" class="btn btn--primary btn--full">Login to Rider Dispatch &rarr;</button>
          </form>

          <div class="demo-creds-box">
            <strong>Pilot Demo Riders (PIN: <code>1234</code>)</strong>
            <span class="muted">One-click login for testing:</span>
            <div class="demo-quick-row">${quickBtns}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderTripCard(order, session) {
    const itemsHtml = order.items
      .map((i) => `<li>${i.qty} &times; <strong>${escapeHtml(i.name)}</strong> (${escapeHtml(i.unit)})</li>`)
      .join('');

    let badgeHtml = '';
    let actionHtml = '';

    if (order.status === 'ready_for_pickup') {
      badgeHtml = `<span class="status-badge status-badge--pending">Ready for Pickup</span>`;
      actionHtml = session.online
        ? `<button type="button" class="btn btn--primary btn--sm" data-action="rider-pickup" data-order-id="${escapeHtml(order.id)}">🛵 Accept &amp; Pick Up from Shop</button>`
        : `<span class="muted" style="font-size:12.5px;">Switch to <strong>Online</strong> above to accept pickups.</span>`;
    } else if (order.status === 'picked_up') {
      badgeHtml = `<span class="status-badge status-badge--active">On the Way to Customer</span>`;
      actionHtml = `
        <button type="button" class="btn btn--primary btn--sm" data-action="rider-deliver" data-order-id="${escapeHtml(order.id)}">
          ✓ Cash Collected (${formatMoney(order.total)}) &mdash; Mark Delivered
        </button>
      `;
    } else {
      badgeHtml = `<span class="status-badge status-badge--delivered">Delivered</span>`;
    }

    return `
      <article class="order-card ${order.status === 'ready_for_pickup' ? 'order-card--highlight' : ''}">
        <div class="order-card__head">
          <div>
            <span class="order-id">${escapeHtml(order.id)} &middot; ${escapeHtml(formatRelativeTime(order.updatedAt || order.createdAt))}</span>
            <h2 class="order-card__shop">Pickup: ${escapeHtml(order.shopName)}</h2>
          </div>
          ${badgeHtml}
        </div>

        <div class="order-meta-grid" style="margin-top:12px;">
          <div><span>Dropoff Customer</span><strong>${escapeHtml(order.customerName)}</strong> &middot; <a href="tel:${escapeHtml(order.phone)}">${escapeHtml(order.phone)}</a></div>
          <div><span>Dropoff Address</span>${escapeHtml(order.address)}</div>
          <div><span>Collect Cash (COD)</span><strong>${formatMoney(order.total)}</strong></div>
        </div>

        ${order.note ? `<div class="inline-alert inline-alert--warn" style="margin:0 0 10px;"><span><strong>Delivery Note:</strong> ${escapeHtml(order.note)}</span></div>` : ''}

        <div class="order-items-mini">
          <ul>${itemsHtml}</ul>
        </div>

        ${actionHtml ? `<div class="pilot-sim-bar"><div class="pilot-sim-bar__group">${actionHtml}</div></div>` : ''}
      </article>
    `;
  }

  function renderDashboardView(session, appState) {
    if (!appState || !Array.isArray(appState.orders)) {
      return `
        <div class="empty-state">
          <h2>No Sector 4B orders loaded yet</h2>
          <p>Open the Customer App (<a href="index.html" target="_blank" rel="noopener">index.html</a>) to place an order, and confirm it in the Seller Panel.</p>
          <button type="button" class="btn btn--secondary" data-action="manual-refresh">Refresh Dispatch</button>
        </div>
      `;
    }

    const availableOrders = appState.orders.filter((o) => o.status === 'ready_for_pickup');
    const activeOrders = appState.orders.filter((o) => o.status === 'picked_up');
    const completedOrders = appState.orders.filter((o) => o.status === 'delivered');
    const codCollected = completedOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

    let listHtml = '';
    if (ui.activeTab === 'available') {
      listHtml =
        availableOrders.length === 0
          ? `
            <div class="empty-state">
              <h2>No orders ready for pickup right now</h2>
              <p>When a shopkeeper marks an order <strong>Ready for Rider</strong> in the <a href="seller.html" target="_blank" rel="noopener">Seller Panel</a>, it appears here automatically.</p>
            </div>
          `
          : `<div class="order-stack">${availableOrders.map((o) => renderTripCard(o, session)).join('')}</div>`;
    } else if (ui.activeTab === 'active') {
      listHtml =
        activeOrders.length === 0
          ? `<div class="empty-state"><h2>No active deliveries</h2><p>Accept an available pickup to start a delivery trip.</p></div>`
          : `<div class="order-stack">${activeOrders.map((o) => renderTripCard(o, session)).join('')}</div>`;
    } else {
      listHtml =
        completedOrders.length === 0
          ? `<div class="empty-state"><h2>No completed deliveries yet</h2><p>Delivered trips and COD totals will appear here.</p></div>`
          : `<div class="order-stack">${completedOrders.map((o) => renderTripCard(o, session)).join('')}</div>`;
    }

    return `
      <div class="section-head">
        <div>
          <span class="muted" style="font-size:12.5px;">${escapeHtml(session.id)} &middot; ${escapeHtml(session.vehicle)}</span>
          <h1 style="margin:2px 0 0;font-size:23px;">Welcome, ${escapeHtml(session.name)}</h1>
        </div>
        <span class="muted" style="font-size:12.5px;">Live dispatch sync active</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-card--warn">
          <div class="kpi-card__label">Available Pickups</div>
          <div class="kpi-card__value">${availableOrders.length}</div>
        </div>
        <div class="kpi-card kpi-card--accent">
          <div class="kpi-card__label">Active Deliveries</div>
          <div class="kpi-card__value">${activeOrders.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Delivered Orders</div>
          <div class="kpi-card__value">${completedOrders.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">COD Collected</div>
          <div class="kpi-card__value">${formatMoney(codCollected)}</div>
        </div>
      </div>

      <div class="tabs-bar" role="tablist">
        <button type="button" class="filter-chip ${ui.activeTab === 'available' ? 'is-active' : ''}" data-action="rider-tab" data-tab="available">
          Available Pickups (${availableOrders.length})
        </button>
        <button type="button" class="filter-chip ${ui.activeTab === 'active' ? 'is-active' : ''}" data-action="rider-tab" data-tab="active">
          Active Deliveries (${activeOrders.length})
        </button>
        <button type="button" class="filter-chip ${ui.activeTab === 'completed' ? 'is-active' : ''}" data-action="rider-tab" data-tab="completed">
          Completed (${completedOrders.length})
        </button>
      </div>

      ${listHtml}
    `;
  }

  function render() {
    const root = document.getElementById('rider-root');
    const session = getSession();
    const appState = readAppState();
    renderHeader(session);

    if (!session) {
      root.innerHTML = renderLoginView();
      bindLoginForm();
      return;
    }

    root.innerHTML = renderDashboardView(session, appState);
  }

  function loginAsRider(riderId) {
    const rider = DEMO_RIDERS.find((r) => r.id === riderId) || DEMO_RIDERS[0];
    setSession({ ...rider, online: true });
    showToast(`Signed in as ${rider.name}.`);
    render();
  }

  function bindLoginForm() {
    const form = document.getElementById('rider-login-form');
    if (!form) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const riderId = document.getElementById('rider-select').value;
      const pin = document.getElementById('rider-pin').value.trim();
      const errEl = document.getElementById('rider-login-error');

      if (pin !== DEMO_PIN) {
        errEl.textContent = 'Invalid PIN. Use demo PIN 1234.';
        return;
      }
      errEl.textContent = '';
      loginAsRider(riderId);
    });
  }

  function acceptAndPickup(orderId) {
    const session = getSession();
    const appState = readAppState();
    if (!session || !appState) return;
    const order = appState.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'ready_for_pickup') return;

    order.status = 'picked_up';
    order.riderName = `${session.name} (En route • ~8 mins)`;
    order.updatedAt = new Date().toISOString();
    writeAppState(appState);
    ui.activeTab = 'active';
    showToast(`Picked up order ${order.id}! Head to customer dropoff.`);
    render();
  }

  function markDelivered(orderId) {
    const session = getSession();
    const appState = readAppState();
    if (!session || !appState) return;
    const order = appState.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'picked_up') return;

    order.status = 'delivered';
    order.riderName = `${session.name} (Delivered)`;
    order.updatedAt = new Date().toISOString();
    writeAppState(appState);
    ui.activeTab = 'completed';
    showToast(`Order ${order.id} marked Delivered! Collected ${formatMoney(order.total)}.`);
    render();
  }

  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    if (action === 'quick-rider-login') {
      loginAsRider(target.getAttribute('data-rider-id'));
    } else if (action === 'rider-logout') {
      setSession(null);
      showToast('Logged out of Rider App.', 'warn');
      render();
    } else if (action === 'toggle-duty') {
      const session = getSession();
      if (!session) return;
      session.online = !session.online;
      setSession(session);
      showToast(`Duty status: ${session.online ? 'ONLINE' : 'OFFLINE'}.`);
      render();
    } else if (action === 'rider-tab') {
      ui.activeTab = target.getAttribute('data-tab');
      render();
    } else if (action === 'rider-pickup') {
      acceptAndPickup(target.getAttribute('data-order-id'));
    } else if (action === 'rider-deliver') {
      markDelivered(target.getAttribute('data-order-id'));
    } else if (action === 'manual-refresh') {
      render();
      showToast('Refreshed dispatch queue.');
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) render();
  });

  // Fallback polling for file:/// sessions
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
