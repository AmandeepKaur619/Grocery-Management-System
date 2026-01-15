$(function() {
    // Get order_id from URL
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("id");

    if (!orderId) {
        alert("Order ID not provided");
        return;
    }

    // API: get full details of order
    $.get(orderDetailsApiUrl + "?order_id=" + orderId, function(response) {

        // Fill customer/order basic info
        $("#orderInfo").html(`
            <p><b>Order ID:</b> ${response.order_id}</p>
            <p><b>Customer Name:</b> ${response.customer_name}</p>
            <p><b>Date:</b> ${response.date_time}</p>
            <p><b>Total Amount:</b> ${response.total} Rs</p>
        `);

        // Fill items table
        let rows = "";
        $.each(response.items, function(i, item){
            rows += `
            <tr>
                <td>${item.product_name}</td>
                <td>${item.price_per_unit} Rs</td>
                <td>${item.quantity}</td>
                <td>${item.total_price} Rs</td>
            </tr>`;
        });

        $("#itemsTable").html(rows);
    });
});
