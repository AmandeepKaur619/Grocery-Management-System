var productListApiUrl = "http://127.0.0.1:5000/getProducts";
var orderDetailsApiUrl = "http://127.0.0.1:5000/getOrderDetails";
var updateOrderApiUrl = "http://127.0.0.1:5000/updateOrder";

// In-memory product store
var PRODUCTS = {};

// ------------------------------------------------------
// Document Ready
// ------------------------------------------------------
$(document).ready(async function () {

    const urlparams = new URLSearchParams(window.location.search);
    const orderId = urlparams.get("orderId");

    if (!orderId) {
        alert("Order ID missing!");
        return;
    }

    // Buttons
    $("#addItemBtn").on("click", () => addEmptyRow());
    $("#resetBtn").on("click", () => loadOrder(orderId));

    $("#updateOrderForm").submit(function (e) {
        e.preventDefault();
        submitUpdatedOrder();
    });

    // ------------------------------------------------------
    // Event Delegation (for dynamic rows) - must be inside ready
    // ------------------------------------------------------
    $("#itemsTable tbody")
        .on("change", ".product-select", function () {
            const $row = $(this).closest("tr");
            const pid = $(this).val();
            if (!pid) return;

            const p = PRODUCTS[String(pid)];
            if (!p) return;

            const price = Number(p.price_per_unit) || 0;
            $row.find(".price").text(price.toFixed(2));

            let qty = Number($row.find(".qty").val());
            if (!qty || qty <= 0) qty = 1;
            $row.find(".qty").val(qty);

            $row.find(".lineTotal").text((qty * price).toFixed(2));
            recalcGrandTotal();
        })
        .on("input", ".qty", function () {
            const $row = $(this).closest("tr");
            let qty = Number($(this).val());
            if (!qty || qty <= 0) qty = 1;
            $(this).val(qty);

            let price = Number($row.find(".price").text()) || 0;
            $row.find(".lineTotal").text((qty * price).toFixed(2));
            recalcGrandTotal();
        })
        .on("click", ".remove-item", function () {
            $(this).closest("tr").remove();
            recalcGrandTotal();
        });

    // Load products first → then order
    try {
        await loadProducts();
    } catch (err) {
        console.error("loadProducts failed:", err);
        // still attempt loadOrder even if products failed
    }
    loadOrder(orderId);
});

// ------------------------------------------------------
// Load Product Catalog
// ------------------------------------------------------
async function loadProducts() {
    const res = await fetch(productListApiUrl);
    if (!res.ok) throw new Error("Failed to load products: " + res.status);
    const list = await res.json();

    PRODUCTS = {};
    list.forEach(p => {
        // use string keys consistently
        PRODUCTS[String(p.product_id)] = p;
    });

    return PRODUCTS;
}

// ------------------------------------------------------
// Add Empty Row OR pre-filled row
// ------------------------------------------------------
function addEmptyRow(item = null) {

    let options = '<option value="">-- Select product --</option>';

    for (let key in PRODUCTS) {
        const p = PRODUCTS[key];
        let selected = item && String(item.product_id) === String(p.product_id) ? "selected" : "";
        options += `<option value="${p.product_id}" ${selected}>${escapeHtml(p.product_name)}</option>`;
    }

    const price = (item && item.price_per_unit != null) ? Number(item.price_per_unit).toFixed(2) : "0.00";
    const qty = item && item.quantity ? item.quantity : 1;
    const lineTotal = (item && item.total_price != null) ? Number(item.total_price).toFixed(2) : (qty * Number(price)).toFixed(2);

    const row = `
        <tr>
            <td>
                <select class="form-control product-select">${options}</select>
            </td>
            <td class="price">${price}</td>
            <td><input type="number" min="1" class="form-control qty" value="${qty}"></td>
            <td class="lineTotal">${lineTotal}</td>
            <td><button type="button" class="btn btn-danger btn-sm remove-item">Remove</button></td>
        </tr>
    `;

    $("#itemsTable tbody").append(row);
    recalcGrandTotal();
}

// ------------------------------------------------------
// Load Order and Fill UI
// ------------------------------------------------------
async function loadOrder(order_id) {
    try {
        const res = await fetch(`${orderDetailsApiUrl}?order_id=${order_id}`);
        if (!res.ok) throw new Error("Order fetch failed: " + res.status);
        const data = await res.json();

        if (!data || !("order_id" in data)) {
            alert("Order not found!");
            return;
        }

        $("#order_id").val(data.order_id);
        $("#customer_name").val(data.customer_name || "");
        $("#order_datetime").text(data.datetime || "");

        $("#itemsTable tbody").empty();

        // If items exist fill rows, otherwise create 1 blank row
        if (Array.isArray(data.items) && data.items.length) {
            data.items.forEach(it => {
                // If product not in PRODUCTS (e.g., product was deleted), add fallback to PRODUCTS map
                if (!PRODUCTS[String(it.product_id)]) {
                    PRODUCTS[String(it.product_id)] = {
                        product_id: it.product_id,
                        product_name: it.product_name || ("Product " + it.product_id),
                        price_per_unit: it.price_per_unit || 0
                    };
                }

                addEmptyRow({
                    product_id: it.product_id,
                    product_name: it.product_name,
                    price_per_unit: it.price_per_unit,
                    quantity: it.quantity,
                    total_price: it.total_price
                });
            });
        } else {
            addEmptyRow();
        }

        // After rows appended, ensure each select/price reflect PRODUCTS data
        $("#itemsTable tbody tr").each(function () {
            const $sel = $(this).find(".product-select");
            const pid = $sel.val();
            if (pid && PRODUCTS[String(pid)]) {
                const p = PRODUCTS[String(pid)];
                $(this).find(".price").text(Number(p.price_per_unit).toFixed(2));
                const qty = Number($(this).find(".qty").val()) || 1;
                $(this).find(".lineTotal").text((qty * Number(p.price_per_unit)).toFixed(2));
            }
        });

        recalcGrandTotal();

    } catch (err) {
        console.error("loadOrder error:", err);
        alert("Failed to load order. Check console for details.");
    }
}

// ------------------------------------------------------
// Grand Total Calculation
// ------------------------------------------------------
function recalcGrandTotal() {
    let total = 0;
    $("#itemsTable tbody tr").each(function () {
        total += Number($(this).find(".lineTotal").text()) || 0;
    });
    $("#grand_total").text(total.toFixed(2));
}

// ------------------------------------------------------
// Submit Updated Order
// ------------------------------------------------------
async function submitUpdatedOrder() {

    const order_id = $("#order_id").val();
    const customer_name = $("#customer_name").val().trim();

    if (!customer_name) {
        alert("Customer name required");
        return;
    }

    let order_details = [];
    let valid = true;

    $("#itemsTable tbody tr").each(function () {
        const pid = $(this).find(".product-select").val();
        const qty = Number($(this).find(".qty").val()) || 1;
        const lineTotal = Number($(this).find(".lineTotal").text()) || 0;

        if (!pid) {
            valid = false;
            return false; // break
        }

        order_details.push({
            product_id: pid,
            quantity: qty,
            total_price: lineTotal.toFixed(2)
        });
    });

    if (!valid) {
        alert("Please select product for all rows.");
        return;
    }
    if (order_details.length === 0) {
        alert("Add at least one item to the order");
        return;
    }

    const payload = {
        order_id,
        customer_name,
        total: $("#grand_total").text(),
        order_details
    };

    try {
        const res = await fetch(updateOrderApiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const result = await res.json();

        if (res.ok && result.status === "success") {
            alert(result.message || "Order updated");
            window.location.href = "orders.html";
        } else {
            alert("Update failed: " + (result.message || JSON.stringify(result)));
        }
    } catch (err) {
        console.error("update error:", err);
        alert("Update failed. See console.");
    }
}

// ------------------------------------------------------
// Escape HTML
// ------------------------------------------------------
function escapeHtml(t) {
    if (!t && t !== 0) return "";
    return String(t).replace(/[&<>"'`=\/]/g, s => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '/': '&#x2F;',
        '`': '&#x60;',
        '=': '&#x3D;'
    })[s]);
}
