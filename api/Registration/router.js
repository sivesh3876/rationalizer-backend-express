const {login} = require('./controller/controller');

const router = require("express").Router();

router.post("/registration", login);


module.exports= router;