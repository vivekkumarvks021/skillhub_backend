const express = require("express");

const { registerEmployer } = require("../controllers/employer.controller");

const {
  validateEmployerRegistration,
} = require("../validators/employer.validator");

const router = express.Router();

router.post("/register", validateEmployerRegistration, registerEmployer);

module.exports = router;
