const app = document.getElementById("app");
const page = document.body.dataset.page;
const money = n => "₹" + Number(n).toFixed(0);

const fallbackFoods = [
{id:"local-1",name:"Paneer Tikka",price:220,description:"Smoky grilled paneer with Indian spices.",image_url:"https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=700"},
{id:"local-2",name:"Butter Chicken",price:320,description:"Creamy tomato gravy with tender chicken.",image_url:"https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=700"},
{id:"local-3",name:"Veg Biryani",price:190,description:"Fragrant rice cooked with aromatic spices.",image_url:"https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=700"},
{id:"local-4",name:"Masala Dosa",price:150,description:"Crispy dosa with chutney and sambar.",image_url:"https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=700"},
{id:"local-5",name:"Chicken Biryani",price:280,description:"Aromatic dum biryani.",image_url:"https://images.unsplash.com/photo-1563379091339-03246963d96c?w=700"},
{id:"local-6",name:"Chocolate Dessert",price:130,description:"A sweet ending to your meal.",image_url:"https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=700"}
];

let foods = [];

const getCart = () => JSON.parse(localStorage.getItem("chandan_cart") || "[]");
const saveCart = c => {
    localStorage.setItem("chandan_cart", JSON.stringify(c));
    updateCount();
};

function updateCount() {
    const el = document.getElementById("cart-count");
    if (el) el.textContent = getCart().reduce((s,x) => s + x.qty, 0);
}

function add(id) {
    let c = getCart();
    let item = c.find(x => String(x.id) === String(id));
    if (item) item.qty++;
    else c.push({id:String(id),qty:1});
    saveCart(c);
    alert("Added to cart!");
}

function changeQty(id,n) {
    let c = getCart();
    let item = c.find(x => String(x.id) === String(id));
    if (item) item.qty += n;
    c = c.filter(x => x.qty > 0);
    saveCart(c);
    location.reload();
}

function banner(t) {
    return `<section class="page-banner"><p class="eyebrow">CHANDAN RESTAURANT</p><h1>${t}</h1></section>`;
}

function foodCards() {
    return foods.map(f => `
    <article class="card">
      <img src="${f.image_url || f.img || ""}" alt="${f.name}">
      <div class="card-body">
        <h3>${f.name}</h3>
        <p>${f.description || f.desc || ""}</p>
        <div class="row">
          <span class="price">${money(f.price)}</span>
          <button class="btn" onclick="add('${f.id}')">Add to Cart</button>
        </div>
      </div>
    </article>`).join("");
}

async function loadFoods() {
    const {data,error} = await sb
        .from("menu_items")
        .select("*")
        .eq("is_available",true)
        .order("created_at");

    if (!error && data && data.length) {
        foods = data;
    } else {
        foods = fallbackFoods;
    }
}

async function currentUser() {
    const {data,error} = await sb.auth.getUser();
    if (error) return null;
    return data.user;
}

async function showHome() {
    app.innerHTML = `
    <section class="hero">
      <div class="hero-content">
        <p class="eyebrow">WELCOME TO CHANDAN RESTAURANT</p>
        <h1>Good Food.<br>Great Moments.</h1>
        <p>Discover delicious flavours, fresh ingredients and warm hospitality.</p>
        <a class="btn" href="menu.html">Explore Menu</a>
        <a class="btn" href="booking.html">Book a Table</a>
      </div>
    </section>
    <section class="section">
      <div class="section-title">
        <p class="eyebrow">OUR SPECIALITIES</p>
        <h2>Customer Favorites</h2>
      </div>
      <div class="grid">${foodCards()}</div>
    </section>`;
}

async function showMenu() {
    app.innerHTML = banner("Our Food Menu") +
    `<section class="section"><div class="grid">${foodCards()}</div></section>`;
}

function showCart() {
    let c = getCart(), total = 0;

    let rows = c.map(x => {
        let f = foods.find(y => String(y.id) === String(x.id));
        if (!f) return "";
        total += Number(f.price) * x.qty;

        return `<div class="card-body row">
          <div><h3>${f.name}</h3><p>${money(f.price)} × ${x.qty}</p></div>
          <div>
            <button class="btn" onclick="changeQty('${f.id}',-1)">−</button>
            <button class="btn" onclick="changeQty('${f.id}',1)">+</button>
          </div>
        </div>`;
    }).join("");

    app.innerHTML = banner("Your Cart") +
    `<section class="page-content">
      ${rows || '<div class="empty"><h2>Your cart is empty</h2><a class="btn" href="menu.html">Explore Menu</a></div>'}
      ${rows ? `<h2>Total: ${money(total)}</h2><a class="btn" href="checkout.html">Checkout</a>` : ""}
    </section>`;
}

async function showCheckout() {
    app.innerHTML = banner("Complete Your Order") + `
    <form class="form" id="checkout">
      <h2>Delivery Details</h2>
      <label>Full Name</label><input id="customer-name" required>
      <label>Phone</label><input id="customer-phone" type="tel" required>
      <label>Address</label><textarea id="customer-address" required></textarea>
      <button class="btn">Place Order</button>
      <p class="notice">Login is required to place an order.</p>
    </form>`;

    document.getElementById("checkout").onsubmit = async e => {
        e.preventDefault();

        const user = await currentUser();
        if (!user) {
            alert("Please login before placing an order.");
            location.href = "login.html";
            return;
        }

        const cart = getCart();
        if (!cart.length) {
            alert("Your cart is empty.");
            return;
        }

        const items = cart.map(x => {
            const f = foods.find(y => String(y.id) === String(x.id));
            return f ? {food:f,qty:x.qty} : null;
        }).filter(Boolean);

        if (!items.length) {
            alert("No valid food items found.");
            return;
        }

        const total = items.reduce((s,x) => s + Number(x.food.price) * x.qty, 0);

        const button = e.target.querySelector("button");
        button.disabled = true;
        button.textContent = "Placing order...";

        try {
            const {data:order,error} = await sb.from("orders").insert({
                customer_id:user.id,
                customer_name:document.getElementById("customer-name").value,
                phone:document.getElementById("customer-phone").value,
                address:document.getElementById("customer-address").value,
                total_amount:total
            }).select().single();

            if (error) throw error;

            const orderItems = items.map(x => ({
                order_id:order.id,
                menu_item_id:String(x.food.id).startsWith("local-") ? null : x.food.id,
                item_name:x.food.name,
                quantity:x.qty,
                unit_price:x.food.price
            }));

            const {error:itemError} = await sb.from("order_items").insert(orderItems);
            if (itemError) throw itemError;

            saveCart([]);
            alert("Order successfully saved in Supabase!");
            location.href = "index.html";
        } catch (err) {
            alert("Order error: " + err.message);
            button.disabled = false;
            button.textContent = "Place Order";
        }
    };
}

async function showBooking() {
    app.innerHTML = banner("Reserve Your Table") + `
    <form class="form" id="booking">
      <h2>Book a Table</h2>
      <label>Name</label><input id="guest-name" required>
      <label>Phone</label><input id="guest-phone" type="tel" required>
      <label>Date</label><input id="guest-date" type="date" required>
      <label>Time</label><input id="guest-time" type="time" required>
      <label>Guests</label>
      <select id="guest-count">
        <option>1</option><option>2</option><option>3</option>
        <option>4</option><option>5</option><option>6</option>
        <option>8</option>
      </select>
      <label>Special Request</label>
      <textarea id="guest-request"></textarea>
      <button class="btn">Request Booking</button>
    </form>`;

    const dateInput = document.getElementById("guest-date");
    dateInput.min = new Date().toISOString().split("T")[0];

    document.getElementById("booking").onsubmit = async e => {
        e.preventDefault();

        const user = await currentUser();
        if (!user) {
            alert("Please login before booking a table.");
            location.href = "login.html";
            return;
        }

        const {error} = await sb.from("reservations").insert({
            customer_id:user.id,
            customer_name:document.getElementById("guest-name").value,
            phone:document.getElementById("guest-phone").value,
            reservation_date:dateInput.value,
            reservation_time:document.getElementById("guest-time").value,
            guests:Number(document.getElementById("guest-count").value),
            special_request:document.getElementById("guest-request").value
        });

        if (error) {
            alert("Booking error: " + error.message);
        } else {
            alert("Your booking request has been saved!");
            e.target.reset();
        }
    };
}

async function showAuth() {
    const register = page === "register";

    app.innerHTML = banner(register ? "Create Account" : "Customer Login") + `
    <form class="form" id="auth">
      <h2>${register ? "Register" : "Welcome Back"}</h2>
      ${register ? '<label>Full Name</label><input id="auth-name" required>' : ""}
      <label>Email</label><input id="auth-email" type="email" required>
      <label>Password</label><input id="auth-password" type="password" minlength="8" required>
      <button class="btn">${register ? "Create Account" : "Login"}</button>
      <p class="notice">${register ? "Already registered?" : "New customer?"}
      <a href="${register ? "login.html" : "register.html"}">${register ? "Login" : "Create account"}</a></p>
    </form>`;

    document.getElementById("auth").onsubmit = async e => {
        e.preventDefault();

        const email = document.getElementById("auth-email").value;
        const password = document.getElementById("auth-password").value;
        const button = e.target.querySelector("button");
        button.disabled = true;

        try {
            if (register) {
                const fullName = document.getElementById("auth-name").value;
                const {data,error} = await sb.auth.signUp({
                    email,
                    password,
                    options:{data:{full_name:fullName}}
                });
                if (error) throw error;

                if (data.session) {
                    alert("Registration successful! You are logged in.");
                    location.href = "index.html";
                } else {
                    alert("Registration successful. Check your email to confirm your account, then login.");
                }
            } else {
                const {error} = await sb.auth.signInWithPassword({email,password});
                if (error) throw error;
                alert("Login successful!");
                location.href = "index.html";
            }
        } catch (err) {
            alert("Authentication error: " + err.message);
        } finally {
            button.disabled = false;
        }
    };
}

async function showAdmin() {
    const user = await currentUser();

    if (!user) {
        app.innerHTML = banner("Admin Login Required") +
        `<section class="page-content"><p>Please login with an authorized admin account.</p><a class="btn" href="../login.html">Login</a></section>`;
        return;
    }

    const {data:isAdmin,error:adminError} = await sb.rpc("is_admin");

    if (adminError || !isAdmin) {
        app.innerHTML = banner("Access Denied") +
        `<section class="page-content"><h2>Admin permission required.</h2><p>This account is not an administrator.</p></section>`;
        return;
    }

    const [ordersResult,bookingsResult,menuResult] = await Promise.all([
        sb.from("orders").select("*").order("created_at",{ascending:false}),
        sb.from("reservations").select("*").order("created_at",{ascending:false}),
        sb.from("menu_items").select("*")
    ]);

    if (ordersResult.error || bookingsResult.error || menuResult.error) {
        app.innerHTML = banner("Admin Dashboard") +
        `<section class="page-content"><p>Could not load dashboard data. ${ordersResult.error?.message || bookingsResult.error?.message || menuResult.error?.message}</p></section>`;
        return;
    }

    const orders = ordersResult.data || [];
    const bookings = bookingsResult.data || [];
    const menu = menuResult.data || [];

    app.innerHTML = banner("Admin Dashboard") + `
    <section class="section">
      <div class="admin-stats">
        <div class="stat">Orders<strong>${orders.length}</strong></div>
        <div class="stat">Bookings<strong>${bookings.length}</strong></div>
        <div class="stat">Menu Items<strong>${menu.length}</strong></div>
      </div>

      <h2>Recent Orders</h2>
      <div class="notice">
        ${orders.map(o => `
          <p><strong>${o.customer_name}</strong> - ${o.phone}
          - ${money(o.total_amount)} - ${o.status}
          <select onchange="updateOrder('${o.id}',this.value)">
            ${["pending","confirmed","preparing","ready","completed","cancelled"].map(s =>
              `<option value="${s}" ${o.status===s?"selected":""}>${s}</option>`
            ).join("")}
          </select></p>`).join("") || "No orders yet."}
      </div>

      <h2>Bookings</h2>
      <div class="notice">
        ${bookings.map(b => `
          <p>${b.customer_name} - ${b.phone} - ${b.reservation_date}
          ${b.reservation_time} - ${b.guests} guests - ${b.status}
          <select onchange="updateBooking('${b.id}',this.value)">
            ${["pending","confirmed","cancelled","completed"].map(s =>
              `<option value="${s}" ${b.status===s?"selected":""}>${s}</option>`
            ).join("")}
          </select></p>`).join("") || "No bookings yet."}
      </div>
    </section>`;
}

window.updateOrder = async (id,status) => {
    const {error} = await sb.from("orders").update({status}).eq("id",id);
    if (error) alert(error.message);
    else alert("Order status updated.");
};

window.updateBooking = async (id,status) => {
    const {error} = await sb.from("reservations").update({status}).eq("id",id);
    if (error) alert(error.message);
    else alert("Booking status updated.");
};

window.add = add;
window.changeQty = changeQty;

async function init() {
    try {
        if (!window.sb) throw new Error("Supabase configuration not loaded.");

        await loadFoods();

        if (page === "home") await showHome();
        else if (page === "menu") await showMenu();
        else if (page === "cart") showCart();
        else if (page === "checkout") await showCheckout();
        else if (page === "booking") await showBooking();
        else if (page === "login" || page === "register") await showAuth();
        else if (page === "admin") await showAdmin();
        else if (page === "about") {
            app.innerHTML = banner("Our Story") +
            `<section class="page-content"><h2>Welcome to Chandan Restaurant</h2><p>We believe great food brings people together. We serve delicious meals, warm hospitality and memorable dining experiences.</p></section>`;
        }
        else if (page === "contact") {
            app.innerHTML = banner("Contact Us") +
            `<section class="page-content"><div class="form"><h2>Get in Touch</h2><p>Add your restaurant address, phone number and email after setup.</p></div></section>`;
        }

        updateCount();
    } catch (err) {
        console.error(err);
        if (app) app.innerHTML = `<section class="page-content"><h2>Something went wrong</h2><p>${err.message}</p></section>`;
    }
}

init();
