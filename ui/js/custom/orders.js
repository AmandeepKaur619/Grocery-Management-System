// endpoints (keep these in common.js or here)
let ordersTableBody;

$(function () {
    ordersTableBody = $("#ordersTableBody");
    loadOrders();
});

async function loadOrders() {
    try {
        let response = await fetch("http://127.0.0.1:5000/getAllOrders");
        let orders = await response.json();

        let tableHTML = "";
        let totalCost = 0;

        for (let order of orders) {

            let dateValue = order.datetime || "—";
            if (dateValue !== "—") {
                try { dateValue = new Date(dateValue).toLocaleString(); } catch {}
            }

            totalCost += parseFloat(order.total);

            tableHTML += `
                <tr>
                    <td>${dateValue}</td>
                    <td>${order.order_id}</td>
                    <td>${order.customer_name}</td>
                    <td>${order.total.toFixed(2)} Rs</td>
                    <td>${order.item_count} item(s)</td>
                    <td>
                        <a href="order-details.html?order_id=${order.order_id}" 
                           class="btn btn-sm btn-info">View</a>

                        <button onclick="deleteOrder(${order.order_id})" 
                                class="btn btn-danger btn-sm">Delete</button>
                    </td>
                </tr>
            `;
        }

        tableHTML += `
            <tr>
                <td colspan="3" style="text-align:right"><b>Total</b></td>
                <td><b>${totalCost.toFixed(2)} Rs</b></td>
                <td colspan="2"></td>
            </tr>
        `;

        ordersTableBody.html(tableHTML);

    } catch (err) {
        console.error("Error loading orders:", err);
    }
}


function deleteOrder(orderId) {
    if (!confirm("Are you sure you want to delete this order?")) return;

    fetch(`http://127.0.0.1:5000/deleteOrder/${orderId}`, {
        method: "DELETE"
    })
    .then(res => res.json())
    .then(r => {
        alert(r.message);
        loadOrders();
    });
}
