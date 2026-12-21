const express = require('express');
const Boom = require('@hapi/boom');

const router = express.Router();

const { asyncWrapper } = require('../middleware');
const {
  createPaymentStatusUpdate,
  markOrderSucceededByPaymentId,
  markOrderNotSucceededByPaymentId,
  updateOrderAdjustedReferenceByPaymentId,
} = require('../db/queries');
const { verifyWebhook } = require('../webhookVerification');

/**
 * Handles incoming webhooks from Plaid. Read more about webhooks:
 * https://plaid.com/docs/api/webhooks/
 */
router.post(
  '/',
  asyncWrapper(async (request, response) => {
    /**
     * PAYMENT_STATUS_UPDATE webhooks are what tell us a payment succeeded,
     * which we treat as authorization to release funds (see
     * markOrderSucceededByPaymentId below). Since that's a real side effect,
     * we only trust the body once we've confirmed Plaid signed it - otherwise
     * this endpoint would let anyone forge that webhook and mark a payment
     * succeeded without any money moving.
     *
     * An alternative to verifying the JWT: don't trust the webhook body's
     * fields at all. Treat the webhook purely as a "something changed, go
     * check" notification, then call paymentInitiationPaymentGet({ payment_id })
     * and read new_payment_status from that response instead of from
     * request.body.
     */
    try {
      await verifyWebhook(
        request.rawBody,
        request.headers['plaid-verification']
      );
    } catch (err) {
      throw Boom.unauthorized(`Webhook verification failed: ${err.message}`);
    }

    const { webhook_code: webhookCode, timestamp: webhookTimestamp } =
      request.body;
    const { io } = request;

    /**
     * Read more about PAYMENT_STATUS_UPDATE webhooks:
     * https://plaid.com/docs/api/products/payment-initiation/#payment_status_update
     */
    if (webhookCode === 'PAYMENT_STATUS_UPDATE') {
      const {
        payment_id: paymentId,
        new_payment_status: paymentStatus,
        adjusted_reference: adjustedReference,
      } = request.body;
      /**
       * It is not strictly required to persist payment status updates themselves but,
       * Plaid recommends doing so for auditability purposes.
       */
      await createPaymentStatusUpdate(
        paymentId,
        paymentStatus,
        webhookTimestamp
      );

      /**
       * PAYMENT_STATUS_INITIATED is the primary success signal: for most EU banks
       * and many UK banks it is the final status a payment reaches.
       * PAYMENT_STATUS_EXECUTED is only a supplementary confirmation. It may
       * arrive hours later or not at all, and some payments report it without
       * ever reporting INITIATED. So we credit the order on whichever arrives
       * first. Marking an order that has already succeeded again doesn't change
       * the balance, so it isn't counted twice when both arrive.
       *
       * Neither status confirms that funds have reached the recipient account.
       * To confirm receipt, match the incoming credit to the payment:
       * https://plaid.com/docs/payment-initiation/reconciliation/
       *
       * Read more about payment statuses:
       * https://plaid.com/docs/payment-initiation/payment-status/
       */
      if (
        paymentStatus === 'PAYMENT_STATUS_INITIATED' ||
        paymentStatus === 'PAYMENT_STATUS_EXECUTED'
      ) {
        /**
         * This payment order was created as part of the link token create process defined in:
         * - server/routes/payments.js
         */
        await markOrderSucceededByPaymentId(paymentId);

        /**
         * If the payer's bank needed a different reference, adjusted_reference is
         * what it actually sent, so it's the value to match incoming credits on.
         */
        if (adjustedReference) {
          await updateOrderAdjustedReferenceByPaymentId(
            paymentId,
            adjustedReference
          );
        }
      }

      /**
       * A payment can still be rejected or fail after reaching INITIATED, so
       * the money we credited above will never arrive. Undo the credit so the
       * balance stops counting it.
       */
      if (
        paymentStatus === 'PAYMENT_STATUS_REJECTED' ||
        paymentStatus === 'PAYMENT_STATUS_FAILED'
      ) {
        await markOrderNotSucceededByPaymentId(paymentId);
      }

      /**
       * This socket message is published to the front-end to trigger a client-side update.
       * It is needed to provide a smooth demo experience and is not a requirement for integrating with Plaid.
       */
      io.emit('USER_UPDATED');
    }

    /**
     * This socket message is published to power the "Developer Console" which is part of this demo.
     * It is not a requirement for integrating with Plaid.
     */
    io.emit('TERMINAL', {
      data: `${webhookCode}\n${JSON.stringify(request.body, null, 2)}`,
      source: 'BACKEND',
      type: 'WEBHOOK',
      time: new Date(webhookTimestamp),
    });

    response.json({ status: 'ok' });
  })
);

module.exports = router;
