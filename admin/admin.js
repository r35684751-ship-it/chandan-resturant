const sb = window.sb;

const $ = (id) => document.getElementById(id);
const dashboard = $("dashboard");
const loginMessage = $("loginMessage");

function notify(message, error = false) {
  const box = $("message");
  box.textContent = message;
  box.style.display = "block";
  box.style.background = error ? "#ffe4e4" : "#e5f7e9";
  box.style.color = error ? "#9b1c1c" : "#176b32";
  window.scrollTo({top: 0, behavior: "smooth"});
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[ch]);
}

function dateText(value) {
  return value ? new Date(value).toLocaleString() : "-";
}

async function checkAdmin() {
  if (!sb) {
    loginMessage.innerHTML = "<h2>Configuration error</h2><p>Supabase client was not loaded. Check js/config.js.</p>";
    return;
  }

  const {data: sessionData, error: sessionError} = await sb.auth.getSession();
  const user = sessionData?.session?.user;

  if (sessionError || !user) {
    loginMessage.innerHTML = "<h2>Login required</h2><p>Please log in through the restaurant website first, then open the admin page.</p>";
    return;
  }

  const {data: allowed, error} = await sb.rpc("is_admin");

  if (error || allowed !== true) {
    loginMessage.innerHTML = "<h2>Access denied</h2><p>This account does not have admin access. Check the profiles role and is_admin() function.</p>";
    return;
  }

  loginMessage.classList.add("hidden");
  dashboard.classList.remove("hidden");
  await loadAll();
}

async function loadAll() {
  await Promise.all([
    loadOrders(),
    loadBookings(),
    loadCategories(),
    loadMenu(),
    loadReviews()
  ]);
}

async function loadOrders() {
  const {data, error} = await sb.from("orders")
    .select("id,customer_name,phone,address,total_amount,status,created_at")
    .order("created_at", {ascending:false});

  if (error) return notify("Orders error: " + error.message, true);

  $("orderCount").textContent = data.length;
  $("ordersBody").innerHTML = data.map(o => `
    <tr>
      <td>${esc(o.customer_name)}</td>
      <td>${esc(o.phone)}</td>
      <td>${esc(o.address)}</td>
      <td>₹${Number(o.total_amount || 0).toFixed(2)}</td>
      <td>${esc(dateText(o.created_at))}</td>
      <td>
        <select data-order="${esc(o.id)}" class="order-status">
          ${["pending","confirmed","preparing","completed","cancelled"].map(s =>
            `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`
          ).join("")}
        </select>
      </td>
    </tr>`).join("") || '<tr><td colspan="6">No orders found.</td></tr>';
}

async function loadBookings() {
  const {data, error} = await sb.from("reservations")
    .select("id,customer_name,phone,reservation_date,reservation_time,guests,special_request,status,created_at")
    .order("created_at", {ascending:false});

  if (error) return notify("Bookings error: " + error.message, true);

  $("bookingCount").textContent = data.length;
  $("bookingsBody").innerHTML = data.map(b => `
    <tr>
      <td>${esc(b.customer_name)}</td>
      <td>${esc(b.phone)}</td>
      <td>${esc(b.reservation_date)}</td>
      <td>${esc(b.reservation_time)}</td>
      <td>${esc(b.guests)}</td>
      <td>${esc(b.special_request)}</td>
      <td>
        <select data-booking="${esc(b.id)}" class="booking-status">
          ${["pending","confirmed","completed","cancelled"].map(s =>
            `<option value="${s}" ${b.status === s ? "selected" : ""}>${s}</option>`
          ).join("")}
        </select>
      </td>
    </tr>`).join("") || '<tr><td colspan="7">No bookings found.</td></tr>';
}

let categories = [];

async function loadCategories() {
  const {data, error} = await sb.from("categories")
    .select("id,name").order("name");

  if (error) return notify("Categories error: " + error.message, true);

  categories = data || [];
  $("categorySelect").innerHTML = '<option value="">Choose category</option>' +
    categories.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
}

async function loadMenu() {
  const {data, error} = await sb.from("menu_items")
    .select("id,category_id,name,description,price,image_url,is_available,created_at")
    .order("created_at", {ascending:false});

  if (error) return notify("Menu error: " + error.message, true);

  $("menuCount").textContent = data.length;
  $("menuBody").innerHTML = data.map(item => {
    const category = categories.find(c => c.id === item.category_id);
    return `<tr>
      <td>${esc(item.name)}<br><span class="small">${esc(item.description)}</span></td>
      <td>${esc(category?.name || "-")}</td>
      <td>₹${Number(item.price).toFixed(2)}</td>
      <td>${item.is_available ? "Yes" : "No"}</td>
      <td>
        <button data-edit="${esc(item.id)}">Edit</button>
        <button class="secondary" data-availability="${esc(item.id)}" data-value="${item.is_available}">
          ${item.is_available ? "Hide" : "Show"}
        </button>
        <button class="danger" data-delete="${esc(item.id)}">Delete</button>
      </td>
    </tr>`;
  }).join("") || '<tr><td colspan="5">No menu items found.</td></tr>';
}

async function loadReviews() {
  const {data, error} = await sb.from("reviews")
    .select("id,customer_name,rating,comment,is_approved,created_at")
    .order("created_at", {ascending:false});

  if (error) return notify("Reviews error: " + error.message, true);

  $("reviewCount").textContent = data.length;
  $("reviewsBody").innerHTML = data.map(r => `
    <tr>
      <td>${esc(r.customer_name)}</td>
      <td>${esc(r.rating)} / 5</td>
      <td>${esc(r.comment)}</td>
      <td>${esc(dateText(r.created_at))}</td>
      <td>
        <button data-review="${esc(r.id)}" data-approved="${r.is_approved}">
          ${r.is_approved ? "Unapprove" : "Approve"}
        </button>
      </td>
    </tr>`).join("") || '<tr><td colspan="5">No reviews found.</td></tr>';
}

$("menuForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const item = {
    name: form.get("name").trim(),
    price: Number(form.get("price")),
    category_id: form.get("category_id"),
    image_url: form.get("image_url").trim() || null,
    description: form.get("description").trim(),
    is_available: true
  };

  const {error} = await sb.from("menu_items").insert(item);
  if (error) return notify("Could not add food: " + error.message, true);

  event.target.reset();
  await loadMenu();
  notify("Food item added successfully.");
});

$("categoryForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = new FormData(event.target).get("name").trim();
  const {error} = await sb.from("categories").insert({name});

  if (error) return notify("Could not add category: " + error.message, true);

  event.target.reset();
  await loadCategories();
  await loadMenu();
  notify("Category added successfully.");
});

document.addEventListener("change", async (event) => {
  if (event.target.matches(".order-status")) {
    const {error} = await sb.from("orders")
      .update({status:event.target.value})
      .eq("id", event.target.dataset.order);
    if (error) return notify("Order update failed: " + error.message, true);
    notify("Order status updated.");
  }

  if (event.target.matches(".booking-status")) {
    const {error} = await sb.from("reservations")
      .update({status:event.target.value})
      .eq("id", event.target.dataset.booking);
    if (error) return notify("Booking update failed: " + error.message, true);
    notify("Booking status updated.");
  }
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.dataset.edit) {
    const {data:item, error} = await sb.from("menu_items")
      .select("*").eq("id", button.dataset.edit).single();
    if (error) return notify(error.message, true);

    const name = prompt("Food name:", item.name);
    if (name === null) return;
    const priceText = prompt("Price:", item.price);
    if (priceText === null) return;
    const description = prompt("Description:", item.description || "");
    if (description === null) return;
    const image_url = prompt("Image URL:", item.image_url || "");
    if (image_url === null) return;

    const price = Number(priceText);
    if (!name.trim() || !Number.isFinite(price) || price <= 0) {
      return notify("Enter a valid food name and price.", true);
    }

    const {error:updateError} = await sb.from("menu_items").update({
      name:name.trim(), price, description, image_url:image_url.trim() || null
    }).eq("id", item.id);

    if (updateError) return notify(updateError.message, true);
    await loadMenu();
    notify("Food item updated.");
  }

  if (button.dataset.availability) {
    const nextValue = button.dataset.value !== "true";
    const {error} = await sb.from("menu_items")
      .update({is_available:nextValue}).eq("id", button.dataset.availability);
    if (error) return notify(error.message, true);
    await loadMenu();
    notify("Menu availability updated.");
  }

  if (button.dataset.delete) {
    if (!confirm("Are you sure you want to delete this food item?")) return;
    const {error} = await sb.from("menu_items")
      .delete().eq("id", button.dataset.delete);
    if (error) return notify("Delete failed: " + error.message, true);
    await loadMenu();
    notify("Food item deleted.");
  }

  if (button.dataset.review) {
    const nextValue = button.dataset.approved !== "true";
    const {error} = await sb.from("reviews")
      .update({is_approved:nextValue}).eq("id", button.dataset.review);
    if (error) return notify("Review update failed: " + error.message, true);
    await loadReviews();
    notify("Review approval updated.");
  }
});

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    button.classList.add("active");
    $(button.dataset.tab).classList.remove("hidden");
  });
});

$("logoutBtn").addEventListener("click", async () => {
  const {error} = await sb.auth.signOut();
  if (error) return notify("Logout failed: " + error.message, true);
  window.location.href = "../login.html";
});

checkAdmin().catch(error => {
  loginMessage.innerHTML = "<h2>Dashboard error</h2><p>" + esc(error.message) + "</p>";
});
