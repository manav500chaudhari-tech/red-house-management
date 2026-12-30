// RED HOUSE - cabin booking and billing
// Data is saved in the browser (localStorage) so timers keep running after refresh.

var STORAGE_KEY = "redHouseDataV1";
var state = null;
var bookingFilter = "all";
var bookingPayFilter = "all";
var cabinSearchText = "";
var cabinStatusFilter = "all";
var checkoutBookingId = null;

// ---------- small helpers ----------
function $(id) { return document.getElementById(id); }
function money(n) { return "Rs. " + Math.round(n).toLocaleString("en-IN"); }
function pad(n) { return (n < 10 ? "0" : "") + n; }

function fmtTime(ts) {
  var d = new Date(ts);
  var h = d.getHours();
  var ampm = h >= 12 ? "PM" : "AM";
  h = h % 12; if (h === 0) h = 12;
  return h + ":" + pad(d.getMinutes()) + " " + ampm;
}
function fmtDate(ts) {
  var d = new Date(ts);
  var months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return d.getDate() + " " + months[d.getMonth()] + " " + d.getFullYear();
}
function fmtDateTime(ts) { return fmtDate(ts) + ", " + fmtTime(ts); }

function fmtDuration(ms) {
  var totalMin = Math.floor(ms / 60000);
  var h = Math.floor(totalMin / 60);
  var m = totalMin % 60;
  if (h === 0) return m + " min";
  return h + " hr " + m + " min";
}
function fmtTimer(ms) {
  var s = Math.max(0, Math.floor(ms / 1000));
  return pad(Math.floor(s / 3600)) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60);
}
function sameDay(a, b) {
  var x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}
function startOfDay(ts) { var d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
function esc(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// keep only digits, up to a fixed length (mobile = 10, age = 2)
function onlyDigits(value, maxLen) {
  return String(value == null ? "" : value).replace(/[^0-9]/g, "").slice(0, maxLen);
}
function digitsOnlyInput(el, maxLen) {
  if (!el) return;
  el.addEventListener("input", function () {
    var clean = onlyDigits(el.value, maxLen);
    if (el.value !== clean) el.value = clean;
  });
}

// ---------- billing ----------
// Uses whatever is saved in Settings, nothing fixed here.
function calculateBill(startTs, endTs) {
  var p = state.settings.pricing;
  var minutes = Math.max(1, Math.ceil((endTs - startTs) / 60000));
  var extraMinutes = Math.max(0, minutes - p.baseMinutes - p.graceMinutes);
  var slabs = extraMinutes > 0 ? Math.ceil(extraMinutes / p.extraMinutes) : 0;
  var extraCharge = slabs * p.extraCharge;
  var total = Math.max(p.minimumCharge, p.baseCharge + extraCharge);
  return {
    minutes: minutes,
    baseCharge: p.baseCharge,
    extraMinutes: extraMinutes,
    slabs: slabs,
    extraCharge: extraCharge,
    total: total
  };
}

// ---------- demo data ----------
function seedData() {
  var now = Date.now();
  var min = 60000, hour = 60 * min, day = 24 * hour;

  var cabinNames = ["Cabin 1","Cabin 2","Cabin 3","Cabin 4","Cabin 5","Cabin 6","Cabin 7","Cabin 8","VIP Cabin","Family Cabin"];
  var cabins = cabinNames.map(function (name, i) { return { id: i + 1, name: name }; });

  var people = [
    ["Jay Patel", 24, "9825014736"], ["Krunal Trivedi", 27, "9714298065"],
    ["Priya Shah", 23, "9909941287"], ["Rahul Desai", 26, "9426813059"],
    ["Sneha Mehta", 25, "9879034512"], ["Amit Solanki", 29, "9638527410"],
    ["Nidhi Joshi", 22, "9898012643"], ["Vivek Parmar", 28, "9724315896"],
    ["Kajal Rana", 24, "9512048376"], ["Hardik Vyas", 31, "9824061739"],
    ["Riya Chauhan", 21, "9978451206"], ["Nilesh Prajapati", 30, "9408735261"],
    ["Divya Nair", 26, "9895723104"], ["Sahil Sheikh", 25, "9737412850"],
    ["Anjali Gupta", 24, "9925038761"], ["Manish Thakor", 33, "9876541290"],
    ["Pooja Iyer", 27, "9624197358"], ["Devang Bhatt", 28, "9712904635"]
  ];
  var customers = people.map(function (p, i) {
    return { id: i + 1, name: p[0], age: p[1], mobile: p[2] };
  });

  var bookings = [];
  var nextId = 1;

  function addCompleted(customerId, cabinId, start, durationMin, method, status, received) {
    var end = start + durationMin * min;
    // bill with the default charges, same formula as calculateBill
    var extra = Math.max(0, durationMin - 60 - 5);
    var slabs = extra > 0 ? Math.ceil(extra / 30) : 0;
    var total = 300 + slabs * 100;
    bookings.push({
      id: nextId++, customerId: customerId, cabinId: cabinId,
      people: 2, idVerified: true, start: start, end: end, status: "completed",
      baseCharge: 300, extraCharge: slabs * 100, adjustment: 0, adjustmentReason: "",
      finalBill: total, paymentMethod: method, paymentStatus: status,
      amountReceived: status === "Paid" ? total : (received || 0)
    });
  }

  // older bookings spread over the last few weeks (repeat customers included)
  var plan = [
    // [daysAgo, hour, minute, customer, cabin, durationMin, method, status, received]
    [26, 15, 12, 2, 3, 74, "UPI", "Paid", 0],
    [24, 18, 41, 5, 1, 118, "Cash", "Paid", 0],
    [22, 13, 7, 1, 9, 96, "UPI", "Paid", 0],
    [21, 19, 26, 8, 4, 58, "Cash", "Paid", 0],
    [19, 16, 53, 3, 2, 143, "UPI", "Paid", 0],
    [18, 12, 19, 11, 6, 67, "Cash", "Paid", 0],
    [16, 20, 4, 6, 10, 171, "UPI", "Paid", 0],
    [15, 14, 37, 1, 3, 88, "Cash", "Paid", 0],
    [14, 17, 22, 13, 5, 61, "UPI", "Paid", 0],
    [12, 15, 48, 9, 7, 129, "Cash", "Paid", 0],
    [11, 18, 15, 4, 2, 79, "UPI", "Unpaid", 0],
    [10, 13, 56, 15, 8, 104, "Cash", "Paid", 0],
    [9, 19, 31, 2, 9, 152, "UPI", "Paid", 0],
    [8, 16, 9, 17, 1, 56, "Cash", "Paid", 0],
    [7, 14, 44, 7, 4, 93, "UPI", "Partially paid", 200],
    [6, 18, 27, 10, 10, 186, "Cash", "Paid", 0],
    [5, 15, 18, 12, 6, 71, "UPI", "Paid", 0],
    [4, 17, 52, 5, 3, 117, "Cash", "Paid", 0],
    [3, 13, 24, 14, 5, 84, "UPI", "Paid", 0],
    [3, 19, 8, 1, 9, 139, "UPI", "Paid", 0],
    [2, 16, 39, 16, 7, 63, "Cash", "Unpaid", 0],
    [2, 18, 57, 8, 2, 108, "UPI", "Paid", 0],
    [1, 14, 16, 3, 4, 91, "Cash", "Paid", 0],
    [1, 17, 43, 18, 8, 76, "UPI", "Paid", 0],
    [1, 19, 29, 6, 10, 164, "Cash", "Partially paid", 300]
  ];
  plan.forEach(function (row) {
    var d = new Date(now - row[0] * day);
    d.setHours(row[1], row[2], 0, 0);
    addCompleted(row[3], row[4], d.getTime(), row[5], row[6], row[7], row[8]);
  });

  // a few finished earlier today
  addCompleted(7, 2, now - 5 * hour - 17 * min, 83, "UPI", "Paid", 0);
  addCompleted(12, 5, now - 3 * hour - 42 * min, 64, "Cash", "Paid", 0);
  addCompleted(4, 7, now - 2 * hour - 9 * min, 57, "Cash", "Unpaid", 0);

  // 4 bookings running right now, started at uneven times
  var running = [
    [1, 3, 23 * min + 41000],
    [9, 1, 47 * min + 12000],
    [14, 9, 78 * min + 53000],
    [2, 6, 125 * min + 8000]
  ];
  running.forEach(function (r) {
    bookings.push({
      id: nextId++, customerId: r[0], cabinId: r[1], people: 2, idVerified: true,
      start: now - r[2], end: null, status: "active",
      baseCharge: 0, extraCharge: 0, adjustment: 0, adjustmentReason: "",
      finalBill: 0, paymentMethod: "", paymentStatus: "", amountReceived: 0
    });
  });

  return {
    settings: {
      businessName: "RED HOUSE",
      contact: "9876543210",
      pricing: {
        baseCharge: 300, baseMinutes: 60,
        extraCharge: 100, extraMinutes: 30,
        graceMinutes: 5, minimumCharge: 300
      }
    },
    cabins: cabins,
    customers: customers,
    bookings: bookings,
    nextCustomerId: customers.length + 1,
    nextBookingId: nextId
  };
}

function loadData() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (raw) { state = JSON.parse(raw); return; }
  } catch (e) { /* fall through to demo data */ }
  state = seedData();
  saveData();
}
function saveData() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

// ---------- lookups ----------
function customerById(id) {
  for (var i = 0; i < state.customers.length; i++)
    if (state.customers[i].id === id) return state.customers[i];
  return { name: "Unknown", mobile: "", age: "" };
}
function cabinById(id) {
  for (var i = 0; i < state.cabins.length; i++)
    if (state.cabins[i].id === id) return state.cabins[i];
  return { name: "Cabin" };
}
function activeBookingForCabin(cabinId) {
  for (var i = 0; i < state.bookings.length; i++) {
    var b = state.bookings[i];
    if (b.cabinId === cabinId && b.status === "active") return b;
  }
  return null;
}
function balanceOf(b) { return Math.max(0, b.finalBill - (b.amountReceived || 0)); }

// ---------- dashboard ----------
// Search by the cabin name saved in Settings (number or name, partial match),
// or by the customer currently inside an occupied cabin.
function cabinMatches(cabin, booking) {
  if (cabinStatusFilter === "free" && booking) return false;
  if (cabinStatusFilter === "occupied" && !booking) return false;
  var q = cabinSearchText.trim().toLowerCase();
  if (!q) return true;
  var compactQ = q.replace(/\s+/g, "");
  var cabinName = cabin.name.toLowerCase();
  if (cabinName.indexOf(q) !== -1) return true;
  if (cabinName.replace(/\s+/g, "").indexOf(compactQ) !== -1) return true;
  if (booking) {
    var customerName = customerById(booking.customerId).name.toLowerCase();
    if (customerName.indexOf(q) !== -1) return true;
    if (customerName.replace(/\s+/g, "").indexOf(compactQ) !== -1) return true;
  }
  return false;
}

function renderDashboard() {
  var now = Date.now();
  var occupied = 0, customersToday = {}, todayCollection = 0, pending = 0;

  state.bookings.forEach(function (b) {
    if (b.status === "active") occupied++;
    if (sameDay(b.start, now)) customersToday[b.customerId] = true;
    if (b.status === "completed") {
      if (sameDay(b.end, now)) todayCollection += b.amountReceived || 0;
      pending += balanceOf(b);
    }
  });

  var items = [
    ["Total cabins", state.cabins.length, ""],
    ["Occupied", occupied, "red"],
    ["Free", state.cabins.length - occupied, "green"],
    ["Customers today", Object.keys(customersToday).length, ""],
    ["Today's collection", money(todayCollection), ""],
    ["Pending amount", money(pending), pending > 0 ? "red" : "green"]
  ];
  $("summaryStrip").innerHTML = items.map(function (it) {
    return '<div class="item"><div class="label">' + it[0] + '</div>' +
           '<div class="value ' + it[2] + '">' + it[1] + "</div></div>";
  }).join("");

  $("todayLabel").textContent = fmtDate(now);

  // All / Free / Occupied chips show overall counts, like the summary above
  var cabinCounts = {
    "all": state.cabins.length,
    "free": state.cabins.length - occupied,
    "occupied": occupied
  };
  var cabinLabels = { "all": "All", "free": "Free", "occupied": "Occupied" };
  var cabinChips = document.querySelectorAll("#cabinStatusFilters button");
  for (var ci = 0; ci < cabinChips.length; ci++) {
    var ckey = cabinChips[ci].getAttribute("data-cabin-filter");
    cabinChips[ci].textContent = cabinLabels[ckey] + " (" + cabinCounts[ckey] + ")";
    cabinChips[ci].classList.toggle("active", ckey === cabinStatusFilter);
  }
  $("cabinSearchClear").hidden = cabinSearchText.length === 0;

  var visibleCabins = state.cabins.filter(function (cabin) {
    return cabinMatches(cabin, activeBookingForCabin(cabin.id));
  });
  $("cabinsEmpty").hidden = visibleCabins.length > 0;

  $("cabinGrid").innerHTML = visibleCabins.map(function (cabin) {
    var b = activeBookingForCabin(cabin.id);
    if (!b) {
      return '<div class="cabin"><div class="name-row"><h3>' + esc(cabin.name) + '</h3>' +
        '<span class="badge free">Free</span></div>' +
        '<div class="rows">No booking running</div>' +
        '<button class="btn btn-small" data-book-cabin="' + cabin.id + '">Book this cabin</button></div>';
    }
    var bill = calculateBill(b.start, now);
    return '<div class="cabin occupied"><div class="name-row"><h3>' + esc(cabin.name) + '</h3>' +
      '<span class="badge busy">Occupied</span></div>' +
      '<div class="rows">' + esc(customerById(b.customerId).name) + " &middot; " + b.people + " people<br>" +
      "In at " + fmtTime(b.start) + "</div>" +
      '<div class="timer" data-timer-start="' + b.start + '">' + fmtTimer(now - b.start) + "</div>" +
      '<div class="rows">Bill so far: <span class="bill">' + money(bill.total) + "</span></div>" +
      '<button class="btn btn-red btn-small" data-end-booking="' + b.id + '">End Booking</button></div>';
  }).join("");
}

// only the timers tick every second, full page re-renders on changes
function tickTimers() {
  var now = Date.now();
  var els = document.querySelectorAll("[data-timer-start]");
  for (var i = 0; i < els.length; i++) {
    els[i].textContent = fmtTimer(now - Number(els[i].getAttribute("data-timer-start")));
  }
}

// ---------- bookings ----------
function inFilter(b) {
  var now = Date.now();
  if (bookingFilter === "all") return true;
  if (bookingFilter === "today") return sameDay(b.start, now);
  if (bookingFilter === "yesterday") return sameDay(b.start, now - 86400000);
  if (bookingFilter === "week") return b.start >= startOfDay(now) - 6 * 86400000;
  if (bookingFilter === "month") {
    var d = new Date(now), s = new Date(b.start);
    return s.getFullYear() === d.getFullYear() && s.getMonth() === d.getMonth();
  }
  return true;
}

function statusPill(b) {
  if (b.status === "active") return '<span class="pill running">Running</span>';
  var cls = b.paymentStatus === "Paid" ? "paid" : (b.paymentStatus === "Unpaid" ? "unpaid" : "partial");
  return '<span class="pill ' + cls + '">' + esc(b.paymentStatus) + "</span>";
}

function inPayFilter(b) {
  if (bookingPayFilter === "all") return true;
  return b.status === "completed" && b.paymentStatus === bookingPayFilter;
}

function renderBookings() {
  var dateRows = state.bookings.filter(inFilter);
  var rows = dateRows.filter(inPayFilter)
    .sort(function (a, b) { return b.start - a.start; });

  // counts on the Paid / Unpaid / Partial chips follow the date filter
  var counts = { "all": dateRows.length, "Paid": 0, "Unpaid": 0, "Partially paid": 0 };
  dateRows.forEach(function (b) {
    if (b.status === "completed" && counts.hasOwnProperty(b.paymentStatus)) counts[b.paymentStatus]++;
  });
  var labels = { "all": "All", "Paid": "Paid", "Unpaid": "Unpaid", "Partially paid": "Partial" };
  var chips = document.querySelectorAll("#bookingPayFilters button");
  for (var i = 0; i < chips.length; i++) {
    var key = chips[i].getAttribute("data-pay-filter");
    chips[i].textContent = labels[key] + " (" + counts[key] + ")";
    chips[i].classList.toggle("active", key === bookingPayFilter);
  }

  var totalBill = 0, received = 0, pending = 0;
  rows.forEach(function (b) {
    if (b.status === "active") {
      totalBill += calculateBill(b.start, Date.now()).total;
    } else {
      totalBill += b.finalBill;
      received += b.amountReceived || 0;
      pending += balanceOf(b);
    }
  });
  $("bookingsSummary").innerHTML =
    "<strong>" + rows.length + (rows.length === 1 ? " booking" : " bookings") + "</strong>" +
    " &middot; Total bill " + money(totalBill) +
    " &middot; Received " + money(received) +
    ' &middot; Pending <span class="' + (pending > 0 ? "pending-amt" : "") + '">' + money(pending) + "</span>";

  $("bookingsEmpty").hidden = rows.length > 0;
  $("bookingsBody").innerHTML = rows.map(function (b) {
    var end = b.end || Date.now();
    var c = customerById(b.customerId);
    var bill = b.status === "active" ? calculateBill(b.start, end).total : b.finalBill;
    return "<tr>" +
      '<td data-label="ID">#' + b.id + "</td>" +
      '<td data-label="Customer"><span class="cust-name">' + esc(c.name) + '</span><span class="cell-sub">' + esc(c.mobile) + "</span></td>" +
      '<td data-label="Cabin">' + esc(cabinById(b.cabinId).name) + "</td>" +
      '<td data-label="In">' + fmtDate(b.start) + '<span class="cell-sub">' + fmtTime(b.start) + "</span></td>" +
      '<td data-label="Out">' + (b.end ? fmtTime(b.end) : '<span class="muted">Still inside</span>') + "</td>" +
      '<td data-label="Time">' + fmtDuration(end - b.start) + "</td>" +
      '<td data-label="Bill" class="bill-cell">' + money(bill) + (b.status === "active" ? '<span class="cell-sub">so far</span>' : "") + "</td>" +
      '<td data-label="Payment">' + statusPill(b) + "</td>" +
      '<td class="view-cell"><button class="btn btn-small" data-view-booking="' + b.id + '">View</button></td></tr>';
  }).join("");
}

// ---------- customers ----------
function customerStats(customerId) {
  var visits = 0, spent = 0, last = 0;
  state.bookings.forEach(function (b) {
    if (b.customerId !== customerId) return;
    visits++;
    if (b.status === "completed") spent += b.finalBill;
    if (b.start > last) last = b.start;
  });
  return { visits: visits, spent: spent, last: last };
}

function renderCustomers() {
  var q = $("customerSearch").value.trim().toLowerCase();
  var list = state.customers.filter(function (c) {
    return !q || c.name.toLowerCase().indexOf(q) !== -1 || c.mobile.indexOf(q) !== -1;
  }).sort(function (a, b) { return customerStats(b.id).last - customerStats(a.id).last; });

  $("customersEmpty").hidden = list.length > 0;
  $("customersBody").innerHTML = list.map(function (c) {
    var s = customerStats(c.id);
    return '<tr class="clickable" data-customer="' + c.id + '">' +
      '<td data-label="Name"><span class="cust-name">' + esc(c.name) + "</span></td>" +
      '<td data-label="Mobile">' + esc(c.mobile) + '</td><td data-label="Age">' + c.age + "</td>" +
      '<td data-label="Visits">' + s.visits + '</td><td data-label="Total spent" class="bill-cell">' + money(s.spent) + "</td>" +
      '<td data-label="Last visit">' + (s.last ? fmtDate(s.last) : "-") + "</td></tr>";
  }).join("");
}

function showCustomerDetail(customerId) {
  var c = customerById(customerId);
  var s = customerStats(customerId);
  var history = state.bookings
    .filter(function (b) { return b.customerId === customerId; })
    .sort(function (a, b) { return b.start - a.start; });

  var rows = history.map(function (b) {
    return '<tr><td data-label="ID">#' + b.id + '</td><td data-label="Cabin">' + esc(cabinById(b.cabinId).name) + "</td>" +
      '<td data-label="In">' + fmtDateTime(b.start) + "</td>" +
      '<td data-label="Time">' + fmtDuration((b.end || Date.now()) - b.start) + "</td>" +
      '<td data-label="Bill" class="bill-cell">' + (b.status === "active" ? "Running" : money(b.finalBill)) + "</td>" +
      '<td data-label="Payment">' + statusPill(b) + "</td></tr>";
  }).join("");

  $("customerDetail").innerHTML =
    '<div class="detail-box"><h3>' + esc(c.name) + "</h3>" +
    '<p class="muted">Mobile: ' + esc(c.mobile) + " &middot; Age: " + c.age +
    " &middot; Visits: " + s.visits + " &middot; Total spent: " + money(s.spent) + "</p>" +
    '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Cabin</th><th>In</th><th>Time</th><th>Bill</th><th>Payment</th></tr></thead>' +
    "<tbody>" + rows + "</tbody></table></div></div>";
  $("customerDetail").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// ---------- payments ----------
function renderPayments() {
  var now = Date.now();
  var todayCollection = 0, outstanding = 0, pendingList = [];

  state.bookings.forEach(function (b) {
    if (b.status !== "completed") return;
    if (sameDay(b.end, now)) todayCollection += b.amountReceived || 0;
    if (balanceOf(b) > 0) { outstanding += balanceOf(b); pendingList.push(b); }
  });
  pendingList.sort(function (a, b) { return b.end - a.end; });

  $("paymentSummary").innerHTML =
    '<div class="item"><div class="label">Today\'s collection</div><div class="value">' + money(todayCollection) + "</div></div>" +
    '<div class="item"><div class="label">Outstanding</div><div class="value ' + (outstanding ? "red" : "green") + '">' + money(outstanding) + "</div></div>" +
    '<div class="item"><div class="label">Pending bills</div><div class="value">' + pendingList.length + "</div></div>";

  $("paymentsEmpty").hidden = pendingList.length > 0;
  $("paymentsBody").innerHTML = pendingList.map(function (b) {
    return '<tr><td data-label="ID">#' + b.id + '</td><td data-label="Customer"><span class="cust-name">' +
      esc(customerById(b.customerId).name) + "</span></td>" +
      '<td data-label="Cabin">' + esc(cabinById(b.cabinId).name) + '</td><td data-label="Date">' + fmtDate(b.end) + "</td>" +
      '<td data-label="Bill" class="bill-cell">' + money(b.finalBill) + '</td><td data-label="Received">' + money(b.amountReceived || 0) + "</td>" +
      '<td data-label="Balance" class="bill-cell">' + money(balanceOf(b)) + '</td><td data-label="Status">' + statusPill(b) + "</td>" +
      '<td class="view-cell"><button class="btn btn-small" data-mark-paid="' + b.id + '">Mark paid</button></td></tr>';
  }).join("");
}

// ---------- reports ----------
function revenueBetween(fromTs, toTs) {
  var total = 0;
  state.bookings.forEach(function (b) {
    if (b.status === "completed" && b.end >= fromTs && b.end < toTs) total += b.amountReceived || 0;
  });
  return total;
}

function renderReports() {
  var now = Date.now(), day = 86400000;
  var completed = state.bookings.filter(function (b) { return b.status === "completed"; });

  var totalMinutes = 0;
  completed.forEach(function (b) { totalMinutes += (b.end - b.start) / 60000; });
  var avg = completed.length ? Math.round(totalMinutes / completed.length) : 0;

  var usage = {};
  state.bookings.forEach(function (b) { usage[b.cabinId] = (usage[b.cabinId] || 0) + 1; });
  var mostUsed = null, mostCount = 0;
  state.cabins.forEach(function (c) {
    if ((usage[c.id] || 0) > mostCount) { mostCount = usage[c.id]; mostUsed = c; }
  });

  var monthStart = new Date(now); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

  var items = [
    ["Today", money(revenueBetween(startOfDay(now), now + 1))],
    ["Last 7 days", money(revenueBetween(startOfDay(now) - 6 * day, now + 1))],
    ["This month", money(revenueBetween(monthStart.getTime(), now + 1))],
    ["Total bookings", completed.length],
    ["Avg. booking time", fmtDuration(avg * 60000)],
    ["Most used cabin", mostUsed ? mostUsed.name : "-"]
  ];
  $("reportSummary").innerHTML = items.map(function (it) {
    return '<div class="item"><div class="label">' + it[0] + '</div><div class="value">' + it[1] + "</div></div>";
  }).join("");

  // simple bar chart for the last 7 days
  var days = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  var cols = [], max = 1;
  for (var i = 6; i >= 0; i--) {
    var from = startOfDay(now) - i * day;
    var amount = revenueBetween(from, from + day);
    if (amount > max) max = amount;
    cols.push({ label: i === 0 ? "Today" : days[new Date(from).getDay()], amount: amount });
  }
  $("weekChart").innerHTML = cols.map(function (c) {
    var h = Math.max(3, Math.round((c.amount / max) * 120));
    return '<div class="col"><div class="amt">' + money(c.amount) + '</div>' +
      '<div class="bar" style="height:' + h + 'px"></div>' +
      '<div class="day">' + c.label + "</div></div>";
  }).join("");

  var maxUsage = Math.max(1, mostCount);
  $("cabinUsage").innerHTML = state.cabins.map(function (c) {
    var count = usage[c.id] || 0;
    return '<div class="usage-row"><span class="u-name">' + esc(c.name) + "</span>" +
      '<span class="u-track"><span class="u-fill" style="display:block;width:' + Math.round(count / maxUsage * 100) + '%"></span></span>' +
      '<span class="u-count">' + count + " bookings</span></div>";
  }).join("");
}

function exportCsv() {
  var lines = ["Booking ID,Customer,Mobile,Cabin,Check-in,Check-out,Duration (min),Bill,Received,Payment status,Method"];
  state.bookings.slice().sort(function (a, b) { return a.start - b.start; }).forEach(function (b) {
    var c = customerById(b.customerId);
    function q(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }
    lines.push([
      b.id, q(c.name), c.mobile, q(cabinById(b.cabinId).name),
      q(fmtDateTime(b.start)), b.end ? q(fmtDateTime(b.end)) : "",
      Math.round(((b.end || Date.now()) - b.start) / 60000),
      b.status === "active" ? "" : b.finalBill,
      b.amountReceived || 0,
      b.status === "active" ? "Running" : b.paymentStatus,
      b.paymentMethod || ""
    ].join(","));
  });

  var blob = new Blob([lines.join("\n")], { type: "text/csv" });
  var link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "red-house-bookings.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

// ---------- settings ----------
function renderSettings() {
  var s = state.settings, p = s.pricing;
  $("businessTitle").textContent = s.businessName;
  document.title = s.businessName + " - Cabin Management";
  $("setBusinessName").value = s.businessName;
  $("setContact").value = s.contact || "";
  $("setBaseCharge").value = p.baseCharge;
  $("setBaseMinutes").value = p.baseMinutes;
  $("setExtraCharge").value = p.extraCharge;
  $("setExtraMinutes").value = p.extraMinutes;
  $("setGrace").value = p.graceMinutes;
  $("setMinimum").value = p.minimumCharge;
  $("pricingNote").textContent =
    "Current charges: " + money(p.baseCharge) + " for first " + p.baseMinutes +
    " minutes, then " + money(p.extraCharge) + " for every extra " + p.extraMinutes +
    " minutes (" + p.graceMinutes + " minutes grace). Minimum bill " + money(p.minimumCharge) + ".";

  $("cabinNameInputs").innerHTML = state.cabins.map(function (c) {
    return "<label>Cabin " + c.id + '<input type="text" data-cabin-name="' + c.id + '" value="' + esc(c.name) + '"></label>';
  }).join("");
}

function saveSettings(event) {
  event.preventDefault();
  var s = state.settings;
  s.businessName = $("setBusinessName").value.trim() || "RED HOUSE";
  s.contact = $("setContact").value.trim();
  s.pricing = {
    baseCharge: Number($("setBaseCharge").value) || 0,
    baseMinutes: Math.max(1, Number($("setBaseMinutes").value) || 60),
    extraCharge: Number($("setExtraCharge").value) || 0,
    extraMinutes: Math.max(1, Number($("setExtraMinutes").value) || 30),
    graceMinutes: Math.max(0, Number($("setGrace").value) || 0),
    minimumCharge: Number($("setMinimum").value) || 0
  };
  var inputs = document.querySelectorAll("[data-cabin-name]");
  for (var i = 0; i < inputs.length; i++) {
    var cabin = cabinById(Number(inputs[i].getAttribute("data-cabin-name")));
    if (inputs[i].value.trim()) cabin.name = inputs[i].value.trim();
  }
  saveData();
  renderAll();
  $("settingsSaved").textContent = "Saved.";
  setTimeout(function () { $("settingsSaved").textContent = ""; }, 2500);
}

// ---------- new booking ----------
function openBookingForm(preselectedCabinId) {
  var free = state.cabins.filter(function (c) { return !activeBookingForCabin(c.id); });
  if (free.length === 0) { alert("All cabins are occupied right now."); return; }

  $("bkCabin").innerHTML = free.map(function (c) {
    return '<option value="' + c.id + '">' + esc(c.name) + "</option>";
  }).join("");
  if (preselectedCabinId) $("bkCabin").value = preselectedCabinId;

  $("bookingForm").reset();
  $("bkPeople").value = 2;
  if (preselectedCabinId) $("bkCabin").value = preselectedCabinId;

  var d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  $("bkStart").value = d.toISOString().slice(0, 16);

  $("bookingError").textContent = "";
  $("bookingModal").hidden = false;
  $("bkName").focus();
}

function startBooking(event) {
  event.preventDefault();
  var name = $("bkName").value.trim();
  $("bkAge").value = onlyDigits($("bkAge").value, 2);
  $("bkMobile").value = onlyDigits($("bkMobile").value, 10);
  var age = Number($("bkAge").value);
  var mobile = $("bkMobile").value;
  var cabinId = Number($("bkCabin").value);
  var error = $("bookingError");

  if (!name) { error.textContent = "Please enter the customer name."; return; }
  if (!/^[0-9]{10}$/.test(mobile)) { error.textContent = "Mobile number should be 10 digits."; return; }
  if (!age || age < 18) { error.textContent = "Age should be 18 or above (2 digits). Please check ID before booking."; return; }
  if (activeBookingForCabin(cabinId)) { error.textContent = "That cabin is already occupied. Pick another cabin."; return; }

  var start = $("bkStart").value ? new Date($("bkStart").value).getTime() : Date.now();
  if (isNaN(start)) start = Date.now();

  // same mobile number = same customer, so visits add up
  var customer = null;
  state.customers.forEach(function (c) { if (c.mobile === mobile) customer = c; });
  if (!customer) {
    customer = { id: state.nextCustomerId++, name: name, age: age, mobile: mobile };
    state.customers.push(customer);
  } else {
    customer.name = name;
    customer.age = age;
  }

  state.bookings.push({
    id: state.nextBookingId++, customerId: customer.id, cabinId: cabinId,
    people: Math.max(1, Number($("bkPeople").value) || 1),
    idVerified: $("bkIdVerified").checked,
    start: start, end: null, status: "active",
    baseCharge: 0, extraCharge: 0, adjustment: 0, adjustmentReason: "",
    finalBill: 0, paymentMethod: "", paymentStatus: "", amountReceived: 0
  });

  saveData();
  $("bookingModal").hidden = true;
  showPage("dashboard");
  renderAll();
}

// ---------- end booking ----------
function checkoutBill() {
  var b = null;
  state.bookings.forEach(function (x) { if (x.id === checkoutBookingId) b = x; });
  if (!b) return null;
  var bill = calculateBill(b.start, Date.now());
  var adjustment = Number($("coAdjustment").value) || 0;
  bill.adjustment = adjustment;
  bill.final = Math.max(0, bill.total - adjustment);
  return { booking: b, bill: bill };
}

function refreshCheckoutFinal() {
  var result = checkoutBill();
  if (result) $("coFinal").textContent = money(result.bill.final);
  $("coReceivedRow").hidden = $("coStatus").value !== "Partially paid";
}

function openCheckout(bookingId) {
  checkoutBookingId = bookingId;
  var result = checkoutBill();
  if (!result) return;
  var b = result.booking, bill = result.bill, p = state.settings.pricing;

  $("checkoutForm").reset();
  $("coAdjustment").value = 0;

  var c = customerById(b.customerId);
  var now = Date.now();
  $("checkoutBody").innerHTML =
    '<div class="checkout-summary">' +
      '<div class="cs-head"><span class="cs-name">' + esc(c.name) + "</span>" +
      '<span class="badge busy">' + esc(cabinById(b.cabinId).name) + "</span></div>" +
      '<div class="info-grid">' +
        '<div><span class="info-label">Mobile</span><span class="info-value">' + esc(c.mobile) + "</span></div>" +
        '<div><span class="info-label">Age / People</span><span class="info-value">' + c.age + " yrs &middot; " + b.people + "</span></div>" +
        '<div><span class="info-label">In</span><span class="info-value">' + fmtTime(b.start) + '<span class="cell-sub">' + fmtDate(b.start) + "</span></span></div>" +
        '<div><span class="info-label">Out (now)</span><span class="info-value">' + fmtTime(now) + '<span class="cell-sub">' + fmtDate(now) + "</span></span></div>" +
        '<div><span class="info-label">Total time</span><span class="info-value">' + fmtDuration(now - b.start) +
          ' <span class="cs-timer" data-timer-start="' + b.start + '">' + fmtTimer(now - b.start) + "</span></span></div>" +
        '<div><span class="info-label">ID verified</span><span class="info-value">' + (b.idVerified ? "Yes" : "No") + "</span></div>" +
      "</div></div>" +
    '<div class="bill-lines">' +
    '<div class="row"><span>Base charge (first ' + p.baseMinutes + ' min)</span><span>' + money(bill.baseCharge) + "</span></div>" +
    '<div class="row"><span>Extra time' + (bill.slabs ? " (" + bill.slabs + " x " + p.extraMinutes + " min)" : "") + '</span><span>' + money(bill.extraCharge) + "</span></div>" +
    "</div>";

  $("checkoutModal").hidden = false;
  refreshCheckoutFinal();
}

function closeBooking(event) {
  event.preventDefault();
  var result = checkoutBill();
  if (!result) return;
  var b = result.booking, bill = result.bill;
  var status = $("coStatus").value;

  b.end = Date.now();
  b.status = "completed";
  b.baseCharge = bill.baseCharge;
  b.extraCharge = bill.extraCharge;
  b.adjustment = bill.adjustment;
  b.adjustmentReason = $("coReason").value.trim();
  b.finalBill = bill.final;
  b.paymentMethod = $("coMethod").value;
  b.paymentStatus = status;
  if (status === "Paid") b.amountReceived = bill.final;
  else if (status === "Unpaid") b.amountReceived = 0;
  else b.amountReceived = Math.min(bill.final, Math.max(0, Number($("coReceived").value) || 0));

  saveData();
  $("checkoutModal").hidden = true;
  renderAll();
}

// ---------- booking details ----------
function showBookingDetail(bookingId) {
  var b = null;
  state.bookings.forEach(function (x) { if (x.id === bookingId) b = x; });
  if (!b) return;
  var c = customerById(b.customerId);
  var running = b.status === "active";
  var billNow = running ? calculateBill(b.start, Date.now()).total : b.finalBill;

  var lines = [
    ["Booking ID", "#" + b.id],
    ["Customer", c.name],
    ["Mobile", c.mobile],
    ["Age", c.age],
    ["People", b.people],
    ["ID verified", b.idVerified ? "Yes" : "No"],
    ["Cabin", cabinById(b.cabinId).name],
    ["Check-in", fmtDateTime(b.start)],
    ["Check-out", b.end ? fmtDateTime(b.end) : "Still inside"],
    ["Total time", fmtDuration((b.end || Date.now()) - b.start)],
    ["Bill", money(billNow) + (running ? " (so far)" : "")]
  ];
  if (!running) {
    lines.push(["Base charge", money(b.baseCharge)]);
    lines.push(["Extra time charge", money(b.extraCharge)]);
    if (b.adjustment) lines.push(["Discount / adjustment", money(b.adjustment) + (b.adjustmentReason ? " (" + b.adjustmentReason + ")" : "")]);
    lines.push(["Payment", b.paymentStatus + " via " + b.paymentMethod]);
    lines.push(["Amount received", money(b.amountReceived || 0)]);
    if (balanceOf(b) > 0) lines.push(["Balance pending", money(balanceOf(b))]);
  }

  $("detailBody").innerHTML =
    '<div class="checkout-summary">' +
      '<div class="cs-head"><span class="cs-name">' + esc(c.name) + "</span>" + statusPill(b) + "</div>" +
      '<div class="info-grid">' + lines.map(function (row) {
        return '<div><span class="info-label">' + row[0] + '</span><span class="info-value">' + esc(row[1]) + "</span></div>";
      }).join("") + "</div></div>";
  $("detailModal").hidden = false;
}

// ---------- page switching ----------
function showPage(page) {
  var tabs = document.querySelectorAll("#mainTabs button");
  for (var i = 0; i < tabs.length; i++)
    tabs[i].classList.toggle("active", tabs[i].getAttribute("data-page") === page);
  // mobile bottom bar: customers/reports/settings live under "More"
  var morePages = ["customers", "reports", "settings"];
  var bnItems = document.querySelectorAll("#bottomNav .bn-item[data-bottom-page]");
  for (var k = 0; k < bnItems.length; k++)
    bnItems[k].classList.toggle("active", bnItems[k].getAttribute("data-bottom-page") === page);
  var moreBtn = $("moreBtn");
  if (moreBtn) moreBtn.classList.toggle("active", morePages.indexOf(page) !== -1);
  var moreRows = document.querySelectorAll("#moreSheet .more-row");
  for (var m = 0; m < moreRows.length; m++)
    moreRows[m].classList.toggle("active", moreRows[m].getAttribute("data-more-page") === page);
  var pages = document.querySelectorAll(".page");
  for (var j = 0; j < pages.length; j++)
    pages[j].classList.toggle("active", pages[j].id === "page-" + page);
  window.scrollTo(0, 0);
}

function renderAll() {
  renderDashboard();
  renderBookings();
  renderCustomers();
  renderPayments();
  renderReports();
  renderSettings();
}

// ---------- events ----------
function init() {
  loadData();
  renderAll();

  $("mainTabs").addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-page]") : null;
    if (btn) showPage(btn.getAttribute("data-page"));
  });

  // mobile bottom bar + More sheet
  $("bottomNav").addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-bottom-page]") : null;
    if (btn) showPage(btn.getAttribute("data-bottom-page"));
  });
  $("newBookingBtnMobile").addEventListener("click", function () { openBookingForm(null); });
  $("moreBtn").addEventListener("click", function () { $("moreSheet").hidden = false; });
  $("moreSheet").addEventListener("click", function (e) {
    if (e.target === $("moreSheet") || (e.target.closest && e.target.closest("[data-close-more]"))) {
      $("moreSheet").hidden = true;
      return;
    }
    var row = e.target.closest ? e.target.closest("[data-more-page]") : null;
    if (row) {
      $("moreSheet").hidden = true;
      showPage(row.getAttribute("data-more-page"));
    }
  });

  $("newBookingBtn").addEventListener("click", function () { openBookingForm(null); });
  $("bookingForm").addEventListener("submit", startBooking);
  $("checkoutForm").addEventListener("submit", closeBooking);
  $("settingsForm").addEventListener("submit", saveSettings);
  $("exportCsvBtn").addEventListener("click", exportCsv);
  $("customerSearch").addEventListener("input", renderCustomers);

  // cabin search + All / Free / Occupied filter on the dashboard
  $("cabinSearch").addEventListener("input", function () {
    cabinSearchText = $("cabinSearch").value;
    renderDashboard();
  });
  $("cabinSearchClear").addEventListener("click", function () {
    cabinSearchText = "";
    $("cabinSearch").value = "";
    renderDashboard();
    $("cabinSearch").focus();
  });
  $("cabinStatusFilters").addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-cabin-filter]") : null;
    if (!btn) return;
    cabinStatusFilter = btn.getAttribute("data-cabin-filter");
    renderDashboard();
  });
  $("clearCabinSearch").addEventListener("click", function () {
    cabinSearchText = "";
    cabinStatusFilter = "all";
    $("cabinSearch").value = "";
    renderDashboard();
  });

  $("bookingFilters").addEventListener("click", function (e) {
    var f = e.target.getAttribute("data-filter");
    if (!f) return;
    bookingFilter = f;
    var btns = document.querySelectorAll("#bookingFilters button");
    for (var i = 0; i < btns.length; i++)
      btns[i].classList.toggle("active", btns[i].getAttribute("data-filter") === f);
    renderBookings();
  });

  $("bookingPayFilters").addEventListener("click", function (e) {
    var f = e.target.getAttribute("data-pay-filter");
    if (!f) return;
    bookingPayFilter = f;
    renderBookings();
  });

  digitsOnlyInput($("bkMobile"), 10);
  digitsOnlyInput($("bkAge"), 2);
  digitsOnlyInput($("setContact"), 10);

  $("coAdjustment").addEventListener("input", refreshCheckoutFinal);
  $("coStatus").addEventListener("change", refreshCheckoutFinal);

  $("resetDemoBtn").addEventListener("click", function () {
    if (!confirm("Reset demo data? Bookings made in this demo will be removed.")) return;
    state = seedData();
    saveData();
    cabinSearchText = "";
    cabinStatusFilter = "all";
    $("cabinSearch").value = "";
    $("customerDetail").innerHTML = "";
    renderAll();
    showPage("dashboard");
  });

  // buttons inside lists (book cabin / end booking / view / mark paid / customer row)
  document.addEventListener("click", function (e) {
    var t = e.target;
    var closeId = t.getAttribute("data-close");
    if (closeId) { $(closeId).hidden = true; return; }
    if (t.getAttribute("data-book-cabin")) { openBookingForm(Number(t.getAttribute("data-book-cabin"))); return; }
    if (t.getAttribute("data-end-booking")) { openCheckout(Number(t.getAttribute("data-end-booking"))); return; }
    if (t.getAttribute("data-view-booking")) { showBookingDetail(Number(t.getAttribute("data-view-booking"))); return; }
    if (t.getAttribute("data-mark-paid")) {
      var id = Number(t.getAttribute("data-mark-paid"));
      state.bookings.forEach(function (b) {
        if (b.id === id) { b.amountReceived = b.finalBill; b.paymentStatus = "Paid"; }
      });
      saveData();
      renderAll();
      return;
    }
    var row = t.closest ? t.closest("[data-customer]") : null;
    if (row) showCustomerDetail(Number(row.getAttribute("data-customer")));
  });

  setInterval(tickTimers, 1000);
  // refresh bill-so-far amounts once a minute
  setInterval(renderDashboard, 60000);
}

document.addEventListener("DOMContentLoaded", init);
