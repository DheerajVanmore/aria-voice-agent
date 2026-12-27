-- =========================================
-- ARIA VOICE AGENT - SEED DATA
-- =========================================

-- DEFAULT AGENT SETTINGS
INSERT INTO agent_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- ASSESSMENT SAMPLE ORDERS
INSERT INTO orders (
    order_id,
    customer_name,
    phone_last4,
    product_name,
    order_value,
    payment_method,
    status,
    carrier,
    tracking_number,
    delivery_notes,
    delivered_at
)
VALUES
(
    'ORD-101',
    'Priya Sharma',
    '4321',
    'Vitamin C Serum (30ml)',
    699,
    'Prepaid',
    'Out for Delivery',
    'BlueDart',
    'BD-982103',
    'Expected by 6 PM today',
    NULL
),
(
    'ORD-102',
    'Rahul Verma',
    '8890',
    'Hydrating Sunscreen SPF 50',
    499,
    'Prepaid',
    'Delivered',
    'Delhivery',
    'DL-441029',
    'Delivered 14 days ago',
    NOW() - INTERVAL '14 days'
),
(
    'ORD-103',
    'Ananya Patel',
    '1177',
    'Green Tea Face Wash + Toner',
    850,
    'COD',
    'Processing',
    NULL,
    NULL,
    'Ordered 3 hours ago',
    NULL
),
(
    'ORD-104',
    'Karan Mehta',
    '5602',
    'Night Repair Cream',
    1250,
    'Prepaid',
    'Delivered',
    'BlueDart',
    'BD-982377',
    'Delivered 3 days ago',
    NOW() - INTERVAL '3 days'
),
(
    'ORD-105',
    'Sneha Iyer',
    '7345',
    'Skincare Gift Box',
    2799,
    'Prepaid',
    'Shipped',
    'Delhivery',
    'DL-441506',
    'Expected in 2 days',
    NULL
),
(
    'ORD-106',
    'Imran Khan',
    '2468',
    'Rose Toner (glass bottle)',
    450,
    'COD',
    'Delivered',
    'BlueDart',
    'BD-982410',
    'Delivered yesterday',
    NOW() - INTERVAL '1 day'
)
ON CONFLICT (order_id) DO UPDATE SET
    customer_name = EXCLUDED.customer_name,
    phone_last4 = EXCLUDED.phone_last4,
    product_name = EXCLUDED.product_name,
    order_value = EXCLUDED.order_value,
    payment_method = EXCLUDED.payment_method,
    status = EXCLUDED.status,
    carrier = EXCLUDED.carrier,
    tracking_number = EXCLUDED.tracking_number,
    delivery_notes = EXCLUDED.delivery_notes,
    delivered_at = EXCLUDED.delivered_at;

