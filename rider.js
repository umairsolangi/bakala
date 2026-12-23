/**
 * Bakala Express — Dedicated Rider Panel (Pilot Fulfillment Controller)
 * - Displays full order details: Seller info (shop, ID, category, address, hours),
 *   full itemized list with prices, customer delivery details, and live elapsed timer.
 * - Rider handles ALL order status updates (Confirm -> Preparing -> Ready -> Picked Up -> Delivered).
 * - Every status update syncs automatically in real time to Seller Panel and Customer App.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'bakala_express_pilot_state_v4';
  const SESSION_KEY = 'bakala_express_rider_session_v1';
  const DEMO_PIN = '1234';

  const DEMO_RIDERS = [
    { id: 'R-101', name: 'Tariq Rider', phone: '0312-4455661', vehicle: 'Honda CD-70 (KHI-4821)' },
    { id: 'R-102', name: 'Kamran Rider', phone: '0321-7788992', vehicle: 'Unique 70cc (KHI-9104)' },
    { id: 'R-103', name: 'Imran Rider', phone: '0333-9900113', vehicle: 'Super Power 70cc (KHI-3319)' }
  ];

  const ORDER_STEPS = [
    { key: 'pending', label: 'Pending' },
    { key: 'confirmed_by_seller', label: 'Confirmed' },
    { key: 'preparing', label: 'Preparing' },
    { key: 'ready_for_pickup', label: 'Ready' },
    { key: 'picked_up', label: 'Picked Up' },
    { key: 'delivered', label: 'Delivered' }
  ];

  const ui = {
    activeTab: 'active', // 'active' | 'new' | 'completed'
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

  function getStatusMeta(status) {
    const map = {
      pending: { label: 'New Order (Pending)', cls: 'status-badge--pending' },
      confirmed_by_seller: { label: 'Confirmed by Rider', cls: 'status-badge--active' },
      preparing: { label: 'Preparing at Seller Shop', cls: 'status-badge--active' },
      ready_for_pickup: { label: 'Ready for Pickup', cls: 'status-badge--open' },
      picked_up: { label: 'Picked Up — On the Way', cls: 'status-badge--active' },
      delivered: { label: 'Completed / Delivered', cls: 'status-badge--delivered' },
      cancelled: { label: 'Cancelled', cls: 'status-badge--cancelled' }
    };
    return map[status] || { label: status, cls: 'status-badge--closed' };
  }

  function renderHeader(session) {
    const actions = document.getElementById('rider-header-actions');
    if (!actions) return;

    if (!session) {
      actions.innerHTML = `
        <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer App ↗</a>
        <a href="seller.html" target="_blank" rel="noopener" class="portal-link portal-link--seller">Seller Monitor ↗</a>
      `;
      return;
    }

    actions.innerHTML = `
      <button type="button" class="btn btn--sm ${session.online ? 'btn--primary' : 'btn--secondary'}" data-action="toggle-duty">
        ${session.online ? '● Online (On Duty)' : '○ Offline'}
      </button>
      <button type="button" class="btn btn--ghost btn--sm" data-action="manual-refresh">↻ Sync</button>
      <a href="index.html" target="_blank" rel="noopener" class="portal-link">Customer ↗</a>
      <a href="seller.html" target="_blank" rel="noopener" class="portal-link portal-link--seller">Seller Monitor ↗</a>
      <button type="button" class="btn btn--danger-outline btn--sm" data-action="rider-logout">Logout</button>
    `;
  }

  function maskPhone(phone) {
    const str = String(phone || '');
    const digits = str.replace(/\D/g, '');
    if (digits.length >= 6) {
      return `${digits.slice(0, 4)}-*****${digits.slice(-2)}`;
    }
    return '****-*******';
  }

  function renderLoginView() {
    const riderOptions = DEMO_RIDERS.map(
      (r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.id)} — ${escapeHtml(r.name)} (${escapeHtml(maskPhone(r.phone))})</option>`
    ).join('');

    return `
      <div class="portal-login-wrap">
        <div class="portal-login-card">
          <span class="portal-login-card__badge portal-login-card__badge--rider">Rider App Login</span>
          <h1>Sign in to manage deliveries</h1>
          <p class="portal-login-card__sub">
            View full seller pickup details, item lists, and customer addresses. All order status updates made here sync live to the Seller Monitor and Customer App.
          </p>

          <form id="rider-login-form" novalidate>
            <div class="form-group">
              <label for="rider-select">Rider Account <span class="req">*</span></label>
              <select id="rider-select" name="riderId" required>
                ${riderOptions}
              </select>
            </div>

            <div class="form-group">
              <label for="rider-pin">PIN Code <span class="req">*</span></label>
              <input type="password" id="rider-pin" name="pin" value="" placeholder="Enter PIN" maxlength="8" required autocomplete="current-password" />
              <span class="field-error" id="rider-login-error" role="alert"></span>
            </div>

            <button type="submit" class="btn btn--primary btn--full">Login to Rider Panel &rarr;</button>
          </form>
        </div>
      </div>
    `;
  }

  function renderRiderControls(order, session) {
    if (order.status === 'delivered' || order.status === 'cancelled') return '';

    if (!session.online) {
      return `<div class="pilot-sim-bar"><span class="muted" style="font-size:12.5px;">Switch to <strong>Online</strong> in the header to update order statuses.</span></div>`;
    }

    let primaryBtn = '';
    let secondaryBtns = '';

    switch (order.status) {
      case 'pending':
        primaryBtn = `
          <button type="button" class="btn btn--primary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="confirmed_by_seller">
            ✓ Accept &amp; Confirm Order
          </button>
        `;
        secondaryBtns = `
          <button type="button" class="btn btn--secondary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="picked_up">
            🛵 Mark Picked Up Directly
          </button>
          <button type="button" class="btn btn--danger-outline btn--sm" data-action="rider-cancel" data-order-id="${escapeHtml(order.id)}">
            Cancel Order
          </button>
        `;
        break;
      case 'confirmed_by_seller':
        primaryBtn = `
          <button type="button" class="btn btn--primary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="preparing">
            📦 Mark Preparing at Shop
          </button>
        `;
        secondaryBtns = `
          <button type="button" class="btn btn--secondary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="picked_up">
            🛵 Mark Picked Up
          </button>
          <button type="button" class="btn btn--danger-outline btn--sm" data-action="rider-cancel" data-order-id="${escapeHtml(order.id)}">
            Cancel Order
          </button>
        `;
        break;
      case 'preparing':
        primaryBtn = `
          <button type="button" class="btn btn--primary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="ready_for_pickup">
            ✓ Mark Ready for Pickup
          </button>
        `;
        secondaryBtns = `
          <button type="button" class="btn btn--secondary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="picked_up">
            🛵 Mark Picked Up
          </button>
        `;
        break;
      case 'ready_for_pickup':
        primaryBtn = `
          <button type="button" class="btn btn--primary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="picked_up">
            🛵 Picked Up — Head to Customer
          </button>
        `;
        break;
      case 'picked_up':
        primaryBtn = `
          <button type="button" class="btn btn--primary btn--sm" data-action="rider-set-status" data-order-id="${escapeHtml(order.id)}" data-next="delivered">
            ✓ Cash Collected (${formatMoney(order.total)}) — Mark Completed
          </button>
        `;
        break;
      default:
        break;
    }

    return `
      <div class="pilot-sim-bar">
        <div class="pilot-sim-bar__group">
          ${primaryBtn}
          ${secondaryBtns}
        </div>
        <span class="muted" style="font-size:11.5px;">Syncs live to Seller &amp; Customer</span>
      </div>
    `;
  }

  function renderOrderCard(order, session, appState) {
    const st = getStatusMeta(order.status);
    const shop = appState && Array.isArray(appState.shops)
      ? appState.shops.find((s) => s.id === order.shopId)
      : null;

    const isActive = !['delivered', 'cancelled'].includes(order.status);
    const stepIdx = ORDER_STEPS.findIndex((s) => s.key === order.status);

    const trackerHtml =
      order.status === 'cancelled'
        ? ''
        : `
          <div class="tracker" role="list" aria-label="Order status progress">
            ${ORDER_STEPS.map((step, idx) => {
              const cls = idx < stepIdx ? 'is-done' : idx === stepIdx ? 'is-current' : '';
              return `
                <div class="tracker__step ${cls}" role="listitem">
                  <div class="tracker__dot" aria-hidden="true">${idx < stepIdx ? '✓' : idx + 1}</div>
                  <span>${escapeHtml(step.label)}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;

    const itemsHtml = order.items
      .map(
        (i) =>
          `<li>${i.qty} &times; <strong>${escapeHtml(i.name)}</strong> (${escapeHtml(i.unit)}) &mdash; ${formatMoney(i.price * i.qty)}</li>`
      )
      .join('');

    const elapsedHtml = isActive
      ? `<span class="elapsed-timer ${getElapsedToneClass(order.createdAt)}" data-elapsed-since="${escapeHtml(order.createdAt)}">
           ⏱ <strong class="elapsed-timer__val">${escapeHtml(formatElapsed(order.createdAt))}</strong>
         </span>`
      : '';

    return `
      <article class="order-card ${order.status === 'pending' ? 'order-card--highlight' : ''}">
        <div class="order-card__head">
          <div>
            <span class="order-id">${escapeHtml(order.id)} &middot; ${escapeHtml(order.paymentMethod || 'Cash on Delivery')}</span>
            <h2 class="order-card__shop">Seller: ${escapeHtml(order.shopName)} <span class="muted" style="font-size:13px;font-weight:500;">(${escapeHtml(order.shopId)})</span></h2>
          </div>
          <div class="seller-head-badges">
            ${elapsedHtml}
            <span class="status-badge ${st.cls}">${escapeHtml(st.label)}</span>
          </div>
        </div>

        ${trackerHtml}

        <!-- Full Seller Pickup + Customer Dropoff Details -->
        <div class="rider-details-split">
          <div class="rider-detail-box">
            <span class="rider-detail-box__tag">1. Pickup From (Seller)</span>
            <strong>${escapeHtml(order.shopName)} (${escapeHtml(order.shopId)})</strong>
            <div>${escapeHtml(shop ? shop.category : 'Sector 4B Vendor')}</div>
            <div class="muted">${escapeHtml(shop ? shop.address : 'Sector 4B, Baldia Town, Karachi')}</div>
            ${shop && shop.hours ? `<div class="muted">Hours: ${escapeHtml(shop.hours)}</div>` : ''}
          </div>

          <div class="rider-detail-box">
            <span class="rider-detail-box__tag">2. Deliver To (Customer)</span>
            <strong>${escapeHtml(order.customerName)}</strong>
            <div>Phone: <a href="tel:${escapeHtml(order.phone)}"><strong>${escapeHtml(order.phone)}</strong></a></div>
            <div>Address: ${escapeHtml(order.address)}</div>
            <div style="margin-top:4px;">Collect COD: <strong>${formatMoney(order.total)}</strong>${order.promoCode ? ` <span class="muted">(${escapeHtml(order.promoCode)})</span>` : ''}</div>
            ${(() => {
              const loc = order.customerLocation;
              if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
                const coords = `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
                const pinUrl = `https://www.google.com/maps?q=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`;
                const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`;
                return `
                  <div class="rider-gps-box">
                    <div style="font-size:12px;font-weight:700;color:var(--color-forest);">📍 Customer Current Location (Live GPS)</div>
                    <div style="font-size:12.5px;">${escapeHtml(loc.label || 'Pinned Customer Location')}</div>
                    <div><span class="gps-coords">${escapeHtml(coords)}${loc.accuracy ? ` (&plusmn;${loc.accuracy}m)` : ''}</span></div>
                    <div class="rider-gps-box__actions">
                      <a href="${escapeHtml(pinUrl)}" target="_blank" rel="noopener" class="btn btn--primary btn--sm">🗺️ View Pin on Map ↗</a>
                      <a href="${escapeHtml(dirUrl)}" target="_blank" rel="noopener" class="btn btn--secondary btn--sm">🧭 Navigate ↗</a>
                    </div>
                  </div>
                `;
              }
              const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${order.address}, Karachi`)}`;
              return `
                <div class="rider-gps-box" style="background:var(--color-surface);border-style:dashed;">
                  <div class="muted" style="font-size:12px;">GPS pin not shared by customer &mdash; use address navigation:</div>
                  <div class="rider-gps-box__actions">
                    <a href="${escapeHtml(searchUrl)}" target="_blank" rel="noopener" class="btn btn--secondary btn--sm">🗺️ Search Address on Map ↗</a>
                  </div>
                </div>
              `;
            })()}
          </div>
        </div>

        ${order.note ? `<div class="inline-alert inline-alert--warn" style="margin:10px 0 0;"><span><strong>Customer Delivery Note:</strong> ${escapeHtml(order.note)}</span></div>` : ''}

        <div class="order-items-mini">
          <div style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--color-text-muted);margin-bottom:6px;">
            3. Order Items (${order.items.reduce((s, i) => s + i.qty, 0)} pcs &middot; Subtotal ${formatMoney(order.subtotal)} + Delivery ${formatMoney(order.deliveryFee)})
          </div>
          <ul>${itemsHtml}</ul>
        </div>

        ${renderRiderControls(order, session)}
      </article>
    `;
  }

  function renderDashboardView(session, appState) {
    if (!appState || !Array.isArray(appState.orders)) {
      return `
        <div class="empty-state">
          <h2>No Sector 4B orders loaded yet</h2>
          <p>Open the <a href="index.html" target="_blank" rel="noopener">Customer App</a> to place an order. All orders immediately appear here for Rider fulfillment.</p>
          <button type="button" class="btn btn--secondary" data-action="manual-refresh">Refresh</button>
        </div>
      `;
    }

    const activeOrders = appState.orders.filter((o) => !['delivered', 'cancelled'].includes(o.status));
    const newOrders = appState.orders.filter((o) => o.status === 'pending');
    const completedOrders = appState.orders.filter((o) => ['delivered', 'cancelled'].includes(o.status));
    const deliveredOrders = appState.orders.filter((o) => o.status === 'delivered');
    const codCollected = deliveredOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

    const visibleOrders =
      ui.activeTab === 'new'
        ? newOrders
        : ui.activeTab === 'completed'
        ? completedOrders
        : activeOrders;

    const listHtml =
      visibleOrders.length === 0
        ? `
          <div class="empty-state">
            <h2>No orders in this queue</h2>
            <p>${
              ui.activeTab === 'completed'
                ? 'Completed and cancelled deliveries will appear here.'
                : 'New orders placed in the Customer App appear here automatically.'
            }</p>
          </div>
        `
        : `<div class="order-stack">${visibleOrders.map((o) => renderOrderCard(o, session, appState)).join('')}</div>`;

    return `
      <div class="section-head">
        <div>
          <span class="muted" style="font-size:12.5px;">${escapeHtml(session.id)} &middot; ${escapeHtml(session.vehicle)}</span>
          <h1 style="margin:2px 0 0;font-size:23px;">Rider Dispatch &mdash; ${escapeHtml(session.name)}</h1>
        </div>
        <span class="muted" style="font-size:12.5px;">Status updates sync live to Seller &amp; Customer</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-card--warn">
          <div class="kpi-card__label">New / Pending</div>
          <div class="kpi-card__value">${newOrders.length}</div>
        </div>
        <div class="kpi-card kpi-card--accent">
          <div class="kpi-card__label">Total Active</div>
          <div class="kpi-card__value">${activeOrders.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Completed Trips</div>
          <div class="kpi-card__value">${deliveredOrders.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">COD Collected</div>
          <div class="kpi-card__value">${formatMoney(codCollected)}</div>
        </div>
      </div>

      <div class="tabs-bar" role="tablist">
        <button type="button" class="filter-chip ${ui.activeTab === 'active' ? 'is-active' : ''}" data-action="rider-tab" data-tab="active">
          All Active Orders (${activeOrders.length})
        </button>
        <button type="button" class="filter-chip ${ui.activeTab === 'new' ? 'is-active' : ''}" data-action="rider-tab" data-tab="new">
          New / Pending (${newOrders.length})
        </button>
        <button type="button" class="filter-chip ${ui.activeTab === 'completed' ? 'is-active' : ''}" data-action="rider-tab" data-tab="completed">
          Completed &amp; History (${completedOrders.length})
        </button>
      </div>

      ${listHtml}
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
        errEl.textContent = 'Invalid PIN code. Please try again.';
        return;
      }
      errEl.textContent = '';
      loginAsRider(riderId);
    });
  }

  function setOrderStatusAsRider(orderId, nextStatus) {
    const session = getSession();
    const appState = readAppState();
    if (!session || !appState) return;
    const order = appState.orders.find((o) => o.id === orderId);
    if (!order) return;

    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();

    if (nextStatus === 'confirmed_by_seller') {
      order.riderName = `${session.name} (Heading to shop)`;
    } else if (nextStatus === 'preparing') {
      order.riderName = `${session.name} (At shop — preparing)`;
    } else if (nextStatus === 'ready_for_pickup') {
      order.riderName = `${session.name} (Ready for pickup)`;
    } else if (nextStatus === 'picked_up') {
      order.riderName = `${session.name} (En route • ~8 mins)`;
    } else if (nextStatus === 'delivered') {
      order.riderName = `${session.name} (Delivered)`;
    }

    writeAppState(appState);

    if (nextStatus === 'delivered') {
      showToast(`Order ${order.id} Completed! Collected ${formatMoney(order.total)}. Synced to Seller & Customer.`);
    } else {
      showToast(`Order ${order.id} updated to: ${getStatusMeta(nextStatus).label}.`);
    }
    render();
  }

  function cancelOrderAsRider(orderId) {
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
    showToast(`Order ${order.id} cancelled and shop stock restored.`, 'warn');
    render();
  }

  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    if (action === 'rider-logout') {
      setSession(null);
      showToast('Logged out of Rider Panel.', 'warn');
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
    } else if (action === 'rider-set-status') {
      setOrderStatusAsRider(target.getAttribute('data-order-id'), target.getAttribute('data-next'));
    } else if (action === 'rider-cancel') {
      cancelOrderAsRider(target.getAttribute('data-order-id'));
    } else if (action === 'manual-refresh') {
      render();
      showToast('Synced latest orders.');
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) render();
  });

  let pollCounter = 0;
  setInterval(() => {
    if (!getSession()) return;
    tickElapsedTimers();
    pollCounter++;
    if (pollCounter % 2 === 0) {
      try {
        const latest = window.localStorage.getItem(STORAGE_KEY) || '';
        if (latest && latest !== ui.lastSnapshot) {
          render();
        }
      } catch {}
    }
  }, 1000);

  document.addEventListener('DOMContentLoaded', render);
})();
