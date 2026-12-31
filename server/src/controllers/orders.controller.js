import supabase from "../config/supabase.js";

const ORDER_COLUMNS =
  "order_id, customer_name, phone_last4, product_name, order_value, payment_method, status, carrier, tracking_number, delivery_notes, delivered_at";

function daysAgoIso(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function buildAssessmentOrders() {
  return [
    {
      order_id: "ORD-101",
      customer_name: "Priya Sharma",
      phone_last4: "4321",
      product_name: "Vitamin C Serum (30ml)",
      order_value: 699,
      payment_method: "Prepaid",
      status: "Out for Delivery",
      carrier: "BlueDart",
      tracking_number: "BD-982103",
      delivery_notes: "Expected by 6 PM today",
      delivered_at: null,
    },
    {
      order_id: "ORD-102",
      customer_name: "Rahul Verma",
      phone_last4: "8890",
      product_name: "Hydrating Sunscreen SPF 50",
      order_value: 499,
      payment_method: "Prepaid",
      status: "Delivered",
      carrier: "Delhivery",
      tracking_number: "DL-441029",
      delivery_notes: "Delivered 14 days ago",
      delivered_at: daysAgoIso(14),
    },
    {
      order_id: "ORD-103",
      customer_name: "Ananya Patel",
      phone_last4: "1177",
      product_name: "Green Tea Face Wash + Toner",
      order_value: 850,
      payment_method: "COD",
      status: "Processing",
      carrier: null,
      tracking_number: null,
      delivery_notes: "Ordered 3 hours ago",
      delivered_at: null,
    },
    {
      order_id: "ORD-104",
      customer_name: "Karan Mehta",
      phone_last4: "5602",
      product_name: "Night Repair Cream",
      order_value: 1250,
      payment_method: "Prepaid",
      status: "Delivered",
      carrier: "BlueDart",
      tracking_number: "BD-982377",
      delivery_notes: "Delivered 3 days ago",
      delivered_at: daysAgoIso(3),
    },
    {
      order_id: "ORD-105",
      customer_name: "Sneha Iyer",
      phone_last4: "7345",
      product_name: "Skincare Gift Box",
      order_value: 2799,
      payment_method: "Prepaid",
      status: "Shipped",
      carrier: "Delhivery",
      tracking_number: "DL-441506",
      delivery_notes: "Expected in 2 days",
      delivered_at: null,
    },
    {
      order_id: "ORD-106",
      customer_name: "Imran Khan",
      phone_last4: "2468",
      product_name: "Rose Toner (glass bottle)",
      order_value: 450,
      payment_method: "COD",
      status: "Delivered",
      carrier: "BlueDart",
      tracking_number: "BD-982410",
      delivery_notes: "Delivered yesterday",
      delivered_at: daysAgoIso(1),
    },
  ];
}

/**
 * GET /api/orders
 * Returns all orders ordered by order_id for the demo test helper box.
 */
export async function listOrders(req, res) {
  try {
    const { data, error } = await supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .order("order_id", { ascending: true });

    if (error) {
      console.error("[Orders List Error]", error);
      return res.status(500).json({
        success: false,
        message: "Failed to load orders",
      });
    }

    return res.status(200).json({
      success: true,
      orders: (data || []).map((row) => ({
        ...row,
        order_value: Number(row.order_value),
      })),
    });
  } catch (err) {
    console.error("[Orders List Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load orders",
    });
  }
}

/**
 * POST /api/orders/reset
 * Restores the six assessment orders without touching call history tables.
 */
export async function resetDemoOrders(req, res) {
  try {
    const seedOrders = buildAssessmentOrders();
    const { data, error } = await supabase
      .from("orders")
      .upsert(seedOrders, { onConflict: "order_id" })
      .select(ORDER_COLUMNS)
      .order("order_id", { ascending: true });

    if (error) {
      console.error("[Orders Reset Error]", error);
      return res.status(500).json({
        success: false,
        message: "Failed to reset demo orders",
      });
    }

    return res.status(200).json({
      success: true,
      orders: (data || []).map((row) => ({
        ...row,
        order_value: Number(row.order_value),
      })),
    });
  } catch (err) {
    console.error("[Orders Reset Exception]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to reset demo orders",
    });
  }
}
