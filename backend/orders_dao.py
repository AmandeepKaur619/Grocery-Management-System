from datetime import datetime
from sql_connection import get_sql_connection

def insert_order(connection, order):
    cursor = connection.cursor()


    total_value = order.get('total') or order.get('grand_total') or 0

    insert_order_query = """
        INSERT INTO orders (customer_name, total, datetime)
        VALUES (%s, %s, %s)
    """
    order_values = (
        order.get('customer_name'),
        float(total_value),
        datetime.now()
    )

    cursor.execute(insert_order_query, order_values)
    order_id = cursor.lastrowid


    insert_item_query = """
        INSERT INTO order_details (order_id, product_id, quantity, total_price)
        VALUES (%s, %s, %s, %s)
    """

    items_data = []
    for item in order['order_details']:
        items_data.append((
            order_id,
            int(item['product_id']),
            float(item['quantity']),
            float(item['total_price'])
        ))

    if items_data:
        cursor.executemany(insert_item_query, items_data)

    connection.commit()
    cursor.close()

    return order_id


def get_all_orders(connection):
    cursor = connection.cursor()

    query = """
        SELECT order_id, customer_name, total, datetime
        FROM orders
        ORDER BY order_id DESC
    """
    cursor.execute(query)

    response = []
    for row in cursor:
        order_id, customer_name, total, dt_value = row

        response.append({
            "order_id": order_id,
            "customer_name": customer_name,
            "total": total,
            "datetime": dt_value   
        })

    cursor.close()
    return response


if __name__ == '__main__':
    conn = get_sql_connection()
    print(get_all_orders(conn))
