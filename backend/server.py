from flask import Flask, request, jsonify 
from flask_cors import CORS
import json
import products_dao, sql_connection, uom_dao ,orders_dao

app = Flask(__name__)
CORS(app)

connection = sql_connection.get_sql_connection()

def ensure_connection():
    global connection
    try:
        if not connection.is_connected():
            connection = sql_connection.get_sql_connection()
    except:
        connection = sql_connection.get_sql_connection()


@app.route('/getProducts',methods=['GET'])
def get_products():
    ensure_connection()
    products =products_dao.get_all_products(connection)
    response =jsonify(products)
    response.headers.add('Access-Control-Allow-Origin','*')
    return response

@app.route('/getUOM',methods=['GET'])
def get_uom():
    ensure_connection()
    response =uom_dao.get_uoms(connection)
    response =jsonify(response)
    response.headers.add('Access-Control-Allow-Origin','*')
    return response

@app.route('/updateProduct', methods=['POST'])
def update_product():
    ensure_connection()
    request_payload = json.loads(request.form['data'])
    product_id = request_payload.get('product_id')
    product_name = request_payload.get('product_name')
    uom_id = request_payload.get('uom_id')
    price_per_unit = request_payload.get('price_per_unit')

    query = "UPDATE products SET product_name=%s, uom_id=%s, price_per_unit=%s WHERE product_id=%s"
    cursor = connection.cursor()
    cursor.execute(query, (product_name, uom_id, price_per_unit, product_id))
    connection.commit()
    cursor.close()

    response = jsonify({'status': 'success'})
    response.headers.add('Access-Control-Allow-Origin', '*')
    return response

@app.route('/deleteProduct',methods=['POST'])
def delete_product():
    ensure_connection()
    return_id=products_dao.delete_product(connection, request.form['product_id'])
    response =jsonify({'products_id': return_id})
    response.headers.add('Access-Control-Allow-Origin','*')
    return response

@app.route('/insertOrder',methods=['POST'])
def insert_order():
    ensure_connection()
    request_payload = json.loads(request.form['data'])
    order_id =orders_dao.insert_order(connection, request_payload)
    response =jsonify({'order_id': order_id})
    response.headers.add('Access-Control-Allow-Origin','*')
    return response

@app.route('/getAllOrders', methods=['GET'])
def get_all_orders():
    ensure_connection()
    cursor = connection.cursor(dictionary=True)

    cursor.execute("""
        SELECT 
            o.order_id,
            o.customer_name,
            o.total,
            o.datetime,
            (SELECT COUNT(*) FROM order_details od WHERE od.order_id = o.order_id) AS item_count
        FROM orders o
        ORDER BY o.order_id DESC
    """)
    
    orders = cursor.fetchall()
    cursor.close()

    response = jsonify(orders)
    response.headers.add('Access-Control-Allow-Origin', '*')
    return response


@app.route('/updateOrder', methods=['POST', 'OPTIONS'])
def update_order():
    ensure_connection()

    # CORS preflight
    if request.method == "OPTIONS":
        response = jsonify({"status": "ok"})
        response.headers.add("Access-Control-Allow-Origin", "*")
        response.headers.add("Access-Control-Allow-Methods", "POST, OPTIONS")
        response.headers.add("Access-Control-Allow-Headers", "Content-Type")
        return response, 200

    try:
        data = request.get_json()

        if not data:
            return jsonify({"status": "error", "message": "No JSON received"}), 400

        order_id = data.get("order_id")
        customer_name = data.get("customer_name")
        order_details = data.get("order_details")

        # ---------- VALIDATION ----------
        if not order_id:
            return jsonify({"status": "error", "message": "order_id missing"}), 400

        if not customer_name:
            return jsonify({"status": "error", "message": "customer_name missing"}), 400

        if not isinstance(order_details, list) or len(order_details) == 0:
            return jsonify({"status": "error", "message": "order_details must be a non-empty array"}), 400

        conn = connection
        cursor = conn.cursor(dictionary=True)

        # Recompute grand total on backend to prevent tampering
        computed_total = 0.0

        # Validate each item before modifying DB
        for item in order_details:
            pid = item.get("product_id")
            qty = item.get("quantity")
            line_total = item.get("total_price")

            if not pid:
                return jsonify({"status": "error", "message": "product_id missing in item"}), 400

            try:
                qty = float(qty)
            except:
                return jsonify({"status": "error", "message": f"Invalid quantity for product {pid}"}), 400

            if qty <= 0:
                return jsonify({"status": "error", "message": f"Invalid quantity for product {pid}"}), 400

            try:
                computed_total += float(line_total)
            except:
                return jsonify({"status": "error", "message": f"Invalid total_price for product {pid}"}), 400

        # ---------- UPDATE MASTER ORDER ----------
        cursor.execute("""
            UPDATE orders
            SET customer_name = %s,
                total = %s
            WHERE order_id = %s
        """, (customer_name, computed_total, order_id))

        # ---------- CLEAR OLD DETAILS ----------
        cursor.execute("DELETE FROM order_details WHERE order_id = %s", (order_id,))

        # ---------- INSERT NEW ITEMS ----------
        for item in order_details:
            cursor.execute("""
                INSERT INTO order_details (order_id, product_id, quantity, total_price)
                VALUES (%s, %s, %s, %s)
            """, (
                order_id,
                item["product_id"],
                item["quantity"],
                item["total_price"]
            ))

        conn.commit()
        cursor.close()

        return jsonify({
            "status": "success",
            "message": "Order updated successfully",
            "order_id": order_id,
            "recalculated_total": computed_total
        }), 200

    except Exception as e:
        print("UPDATE ERROR:", str(e))
        return jsonify({"status": "error", "message": str(e)}), 500


    
@app.route('/deleteOrder/<int:order_id>', methods=['DELETE'])
def delete_order(order_id):
    ensure_connection()
    try:
        conn = connection
        cursor = conn.cursor()

        cursor.execute("DELETE FROM order_details WHERE order_id=%s", (order_id,))
        cursor.execute("DELETE FROM orders WHERE order_id=%s", (order_id,))

        conn.commit()
        cursor.close()

        return jsonify({"status": "success", "message": "Order deleted successfully"})

    except Exception as e:
        print("DELETE ERROR:", str(e))
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/getOrderDetails', methods=['GET'])
def get_order_details():
    ensure_connection()
    try:
        order_id = request.args.get("order_id")

        if not order_id:
            return jsonify({"error": "order_id is required"}), 400

        conn = connection
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT order_id, customer_name, total, datetime
            FROM orders
            WHERE order_id = %s
        """, (order_id,))
        order_info = cursor.fetchone()

        if not order_info:
            return jsonify({"error": "Order not found"}), 404

        cursor.execute("""
            SELECT 
                od.product_id,
                p.product_name,
                p.price_per_unit,
                od.quantity,
                od.total_price
            FROM order_details od
            LEFT JOIN products p ON p.product_id = od.product_id
            WHERE od.order_id = %s
        """, (order_id,))

        items = cursor.fetchall()

        for it in items:
            if not it["product_name"]:
                it["product_name"] = f"Product {it['product_id']}"
            if not it["price_per_unit"]:
                it["price_per_unit"] = 0

        cursor.close()

        response = jsonify({
            "order_id": order_info["order_id"],
            "customer_name": order_info["customer_name"],
            "total": order_info["total"],
            "datetime": order_info["datetime"],
            "items": items
        })

        response.headers.add('Access-Control-Allow-Origin', '*')
        return response

    except Exception as e:
        print("Error:", e)
        return jsonify({"error": str(e)}), 500


@app.route('/insertProduct',methods=['POST'])
def insert_product():
    ensure_connection()
    request_payload = json.loads(request.form['data'])
    product_id =products_dao.insert_new_product(connection, request_payload)
    response =jsonify({'products_id': product_id})
    response.headers.add('Access-Control-Allow-Origin','*')
    return response


if __name__ == "__main__":
    print("starting flask server")
    app.run(debug=True)