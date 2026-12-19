/**
 * @file The application root. Defines the Express server configuration.
 */

const socketIo = require('socket.io');

const express = require('express');
const logger = require('morgan');

const { errorHandler } = require('./middleware');

const {
  usersRouter,
  sessionsRouter,
  unhandledRouter,
  paymentsRouter,
  webhooksRouter,
} = require('./routes');
const { prettyPrintResponse } = require('./util');
const { plaidTraffic } = require('./plaid');

const app = express();

const { PORT } = process.env;

const server = app.listen(PORT, () => {
  console.log(`listening on port ${PORT}`);
});

const io = socketIo(server, {
  cors: {
    origin: 'http://localhost:3002',
    methods: ['*'],
    allowedHeaders: ['*'],
    credentials: true,
  },
  allowEIO3: true,
});

// middleware to pass socket to each request object
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Set socket.io listeners.
io.on('connection', socket => {
  console.log('SOCKET CONNECTED');

  socket.on('disconnect', () => {
    console.log('SOCKET DISCONNECTED');
  });
});

plaidTraffic.on('request', request => {
  io.emit('TERMINAL', {
    data: request.data,
    url: request.url,
    source: 'BACKEND',
    type: 'REQUEST',
    time: Date.now(),
  });
  prettyPrintResponse(request);
});

plaidTraffic.on('response', response => {
  io.emit('TERMINAL', {
    data: JSON.stringify(response.data, null, 2),
    source: 'BACKEND',
    type: 'RESPONSE',
    time: Date.now(),
  });
  prettyPrintResponse(response);
});

app.use(logger('dev'));
/**
 * Webhook verification needs the exact bytes Plaid signed, not the parsed-then-
 * reserialized body, so we stash the raw buffer alongside req.body here rather
 * than re-deriving it later.
 */
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: false }));

app.use('/users', usersRouter);
app.use('/sessions', sessionsRouter);
app.use('/payments', paymentsRouter);
app.use('/webhooks', webhooksRouter);
app.use('/{*path}', unhandledRouter);

// Error handling has to sit at the bottom of the stack.
// https://github.com/expressjs/express/issues/2718
app.use(errorHandler);
