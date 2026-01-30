(function () {
  const form = document.getElementById('ordersForm');
  const phoneInput = document.getElementById('phone');
  const fetchBtn = document.getElementById('fetchBtn');
  const paymentMessage = document.getElementById('paymentMessage');
  const ordersSection = document.getElementById('ordersSection');
  const ordersList = document.getElementById('ordersList');
  const ordersEmpty = document.getElementById('ordersEmpty');

  function showMessage(msg, type) {
    paymentMessage.textContent = msg;
    paymentMessage.className = 'payment-message ' + (type || '');
    paymentMessage.classList.remove('hidden');
  }

  function hideMessage() {
    paymentMessage.classList.add('hidden');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function formatStatus(s) {
    const map = {
      pending_payment: 'Awaiting payment',
      pending: 'Processing',
      paid: 'Paid',
      completed: 'Completed',
      failed: 'Failed',
    };
    return map[s] || s;
  }

  function renderOrders(orders) {
    if (!orders.length) {
      ordersSection.classList.add('hidden');
      ordersEmpty.classList.remove('hidden');
      return;
    }
    ordersEmpty.classList.add('hidden');
    ordersSection.classList.remove('hidden');
    ordersList.innerHTML = orders
      .map(
        (o) => `
      <article class="order-card" data-order-id="${escapeHtml(o.orderId)}">
        <div class="order-card-header">
          <div>
            <span class="order-id">${escapeHtml(o.orderId)}</span>
            <span class="order-date">${formatDate(o.createdAt)}</span>
          </div>
          <span class="order-status ${escapeHtml(o.status)}">${formatStatus(o.status)}</span>
        </div>
        <div class="order-card-body">
          <div class="order-items">
            ${(o.items || [])
              .map((i) => `${escapeHtml(i.name)} × ${i.quantity || 1}`)
              .join(' · ')}
          </div>
          <div class="order-total">Total: GHS ${(o.total || 0).toFixed(2)}</div>
        </div>
      </article>
    `
      )
      .join('');
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function checkPaymentParams() {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    const order = params.get('order');
    if (!payment || !order) return;
    if (payment === 'success') {
      showMessage('Payment successful for order ' + order + '. Your data will be delivered shortly.', 'success');
    } else if (payment === 'failed') {
      showMessage('Payment failed for order ' + order + '. Please try again.', 'error');
    } else {
      showMessage('Something went wrong. Please try again or contact support.', 'error');
    }
    window.history.replaceState({}, '', '/orders');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    const phone = phoneInput.value.trim().replace(/\s/g, '');
    if (!/^0\d{9}$/.test(phone)) {
      showMessage('Please enter a valid Ghana phone number (0XXXXXXXXX).', 'error');
      return;
    }
    hideMessage();
    fetchBtn.disabled = true;
    fetchBtn.textContent = 'Loading…';
    fetch('/api/orders?phone=' + encodeURIComponent(phone))
      .then((r) => r.json())
      .then((data) => {
        renderOrders(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        showMessage('Could not load orders. Please try again.', 'error');
        ordersSection.classList.add('hidden');
        ordersEmpty.classList.add('hidden');
      })
      .finally(() => {
        fetchBtn.disabled = false;
        fetchBtn.textContent = 'View orders';
      });
  });

  checkPaymentParams();
})();
