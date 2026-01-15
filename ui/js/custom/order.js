var productPrices = {};
var productOptions = '';

$(function () {
    // Load product list
    $.get(productListApiUrl, function (response) {
        if (response) {
            var options = '<option value="">--Select--</option>';
            $.each(response, function (index, product) {
                options += '<option value="' + product.product_id + '">' + product.product_name + '</option>';
                productPrices[product.product_id] = product.price_per_unit;
            });
            productOptions = options;
            $(".product-box").find("select").html(options);
        }
    });
});

// Add new product row
$("#addMoreButton").click(function () {
    var row = $(".product-box").html();
    $(".product-box-extra").append(row);

    // Reset values for the new row
    $(".product-box-extra .product-price").last().val('0.0');
    $(".product-box-extra .product-qty").last().val('1');
    $(".product-box-extra .product-total").last().val('0.0');
});

// Remove a row
$(document).on("click", ".remove-row", function () {
    $(this).closest('.row').remove();
    calculateValue();
});

// When product changes → update price + total
$(document).on("change", ".cart-product", function () {
    var product_id = $(this).val();
    var price = productPrices[product_id] || 0;
    $(this).closest('.row').find('#product_price').val(price);
    calculateValue();
});

// When quantity changes → update totals
$(document).on("input", ".product-qty", function () {
    calculateValue();
});

// ✅ NEW: When price is edited manually → update totals too
$(document).on("input", "#product_price", function () {
    calculateValue();
});

// Save order
$("#saveOrder").on("click", function () {
    var formData = $("form").serializeArray();
    var requestPayload = {
        customer_name: null,
        total: null,
        order_details: []
    };

    for (var i = 0; i < formData.length; i++) {
        var element = formData[i];
        var lastDetail = null;

        switch (element.name) {
            case 'customerName':
                requestPayload.customer_name = element.value.trim();
                break;
            case 'product_grand_total':
                requestPayload.total = parseFloat(element.value) || 0;
                break;
            case 'product':
                requestPayload.order_details.push({
                    product_id: element.value,
                    quantity: null,
                    total_price: null
                });
                break;
            case 'qty':
                lastDetail = requestPayload.order_details[requestPayload.order_details.length - 1];
                if (lastDetail) lastDetail.quantity = element.value;
                break;
            case 'item_total':
                lastDetail = requestPayload.order_details[requestPayload.order_details.length - 1];
                if (lastDetail) lastDetail.total_price = element.value;
                break;
        }
    }


    // ✅ VALIDATION CHECKS
    if (!requestPayload.customer_name) {
        alert("⚠️ Please enter the customer name before saving the order.");
        return;
    }

    if (requestPayload.total <= 0) {
        alert("⚠️ Please add at least one product with a valid price before saving the order.");
        return;
    }

    console.log("✅ Sending payload:", requestPayload);

    // Send order data to Flask backend
    callApi("POST", orderSaveApiUrl, {
        data: JSON.stringify(requestPayload)
    });
});
