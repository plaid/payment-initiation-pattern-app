/**
 * @file Defines the connection to the Plaid client.
 */

const EventEmitter = require('events');
const { PlaidClient, PlaidEnvironment } = require('plaid');

// Your Plaid API keys and secrets are loaded as environment variables.
// They are set in your `.env` file. See the repo README for more info.
const {
  PLAID_CLIENT_ID,
  PLAID_ENV,
  PLAID_SECRET_PRODUCTION,
  PLAID_SECRET_SANDBOX,
} = process.env;

// The Plaid secret is unique per environment.
const PLAID_SECRET =
  PLAID_ENV === 'production' ? PLAID_SECRET_PRODUCTION : PLAID_SECRET_SANDBOX;

// We want to log requests to / responses from the Plaid API (via the Plaid client), as this data
// can be useful for troubleshooting. The client sends every request through loggingFetch, which
// emits each request and successful response on plaidTraffic.
const plaidTraffic = new EventEmitter();

// Logging failures are swallowed so they can never fail the Plaid call itself.
const emitSafely = (event, getPayload) =>
  Promise.resolve()
    .then(getPayload)
    .then(payload => plaidTraffic.emit(event, payload))
    .catch(err => console.error(`Failed to log Plaid ${event}:`, err));

const loggingFetch = async (url, init) => {
  await emitSafely('request', () => ({ url: String(url), data: init.body }));
  const response = await fetch(url, init);
  if (response.ok) {
    await emitSafely('response', async () => ({
      data: await response.clone().json(),
    }));
  }
  return response;
};

const client = new PlaidClient({
  environment:
    PLAID_ENV === 'production'
      ? PlaidEnvironment.Production
      : PlaidEnvironment.Sandbox,
  clientId: PLAID_CLIENT_ID,
  secret: PLAID_SECRET,
  version: '2020-09-14',
  fetch: loggingFetch,
});

module.exports = {
  plaid: client,
  plaidTraffic,
};
