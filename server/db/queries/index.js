/**
 * @file Exports the queries for interacting with the database.
 */

const { createAccount, retrieveAccountsByUserId } = require('./accounts');

const {
  createUser,
  retrieveUserById,
  retrieveUserByUsername,
} = require('./users');
const {
  reserveOrderId,
  retrieveOrdersByAccountIds,
  createOrder,
  markOrderSucceededByPaymentId,
  markOrderNotSucceededByPaymentId,
  updateOrderAdjustedReferenceByPaymentId,
} = require('./orders');
const {
  createPaymentStatusUpdate,
  retrievePaymentStatusUpdatesByPaymentIds,
} = require('./payment_status_updates');

module.exports = {
  // users
  createUser,
  retrieveUserById,
  retrieveUserByUsername,
  // accounts
  createAccount,
  retrieveAccountsByUserId,
  // orders
  reserveOrderId,
  createOrder,
  retrieveOrdersByAccountIds,
  markOrderSucceededByPaymentId,
  markOrderNotSucceededByPaymentId,
  updateOrderAdjustedReferenceByPaymentId,
  // payment status updates
  createPaymentStatusUpdate,
  retrievePaymentStatusUpdatesByPaymentIds,
};
