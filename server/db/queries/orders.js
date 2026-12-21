/**
 * @file Defines the queries for the orders table.
 */

const format = require('pg-format');
const db = require('..');

const reserveOrderId = async () => {
  const { rows } = await db.query(
    "SELECT nextval(pg_get_serial_sequence('orders', 'id')) AS id"
  );
  return rows[0].id;
};

const createOrder = async (
  orderId,
  accountId,
  paymentId,
  paymentReference,
  endToEndId,
  amount
) => {
  const query = {
    text: `
        INSERT INTO orders
          (
            id,
            account_id,
            payment_id,
            payment_reference,
            end_to_end_id,
            amount
          )
        VALUES
          ($1, $2, $3, $4, $5, $6)
        RETURNING
          *
      `,
    values: [
      orderId,
      accountId,
      paymentId,
      paymentReference,
      endToEndId,
      amount,
    ],
  };
  const { rows } = await db.query(query);
  return rows[0];
};

const retrieveOrdersByAccountIds = async accountIds => {
  if (accountIds.length === 0) {
    return [];
  }
  const query =
    'SELECT * FROM orders WHERE account_id IN (%L) ORDER BY id DESC';
  const sql = format(query, accountIds);
  const { rows } = await db.query(sql);
  return rows;
};

const markOrderSucceededByPaymentId = async paymentId => {
  const query = {
    text: 'UPDATE orders SET payment_succeeded = true WHERE payment_id = $1',
    values: [paymentId],
  };
  const { rows } = await db.query(query);
  return rows;
};

const markOrderNotSucceededByPaymentId = async paymentId => {
  const query = {
    text: 'UPDATE orders SET payment_succeeded = false WHERE payment_id = $1',
    values: [paymentId],
  };
  const { rows } = await db.query(query);
  return rows;
};

const updateOrderAdjustedReferenceByPaymentId = async (
  paymentId,
  adjustedReference
) => {
  const query = {
    text: 'UPDATE orders SET adjusted_reference = $2 WHERE payment_id = $1',
    values: [paymentId, adjustedReference],
  };
  const { rows } = await db.query(query);
  return rows;
};

module.exports = {
  reserveOrderId,
  createOrder,
  retrieveOrdersByAccountIds,
  markOrderSucceededByPaymentId,
  markOrderNotSucceededByPaymentId,
  updateOrderAdjustedReferenceByPaymentId,
};
