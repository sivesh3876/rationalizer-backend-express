const { exitWithPause } = require('./waitForExit');

process.on('uncaughtException', (err) => {
  console.error('[fatal] Uncaught exception:', err && err.stack ? err.stack : err);
  exitWithPause(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[fatal] Unhandled rejection:', reason && reason.stack ? reason.stack : reason);
  exitWithPause(1);
});

const express = require('express');
const cors = require('cors');

const app = express();

const bodyParser = require("body-parser");
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());

app.use(cors());

const port = 3002;


const templateRoute = require('./api/tamplate/router');
const registrationRoute = require('./api/Registration/router');
const dashboardRoute = require('./api/dashboard/router');


app.use('/api/template', templateRoute);
app.use('/api/user', registrationRoute);
app.use('/api/dashboard', dashboardRoute);

const server = app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});

server.on('error', (err) => {
  console.error('[error] Server failed to start:', err && err.stack ? err.stack : err);
  exitWithPause(1);
});