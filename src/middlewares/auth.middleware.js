const { authenticateSession } = require("../services/authSession.service");

async function requireAuth(req, res, next) {
  try {
    // 1. Extract JWT from cookie
    const token = req.cookies?.token;

    // 2. Authenticate session
    const { user } = await authenticateSession(token);

    // 3. Attach authenticated user to request
    req.user = user;

    next();
  } catch (error) {
    // 4. Handle authentication errors
    if (error.statusCode === 401) {
      return res.status(401).json({
        success: false,
        message: error.message,
      });
    }

    // 5. Forward unexpected errors
    next(error);
  }
}

module.exports = requireAuth;
