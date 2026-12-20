const authService = require("../services/auth.service");

const { revokeSession } = require("../services/authSession.service");

const { getIO } = require("../socket/socket.server");

const { getSessionRoom } = require("../socket/utils/socketRooms.utils");

// ==================== Signup ====================

async function signup(req, res, next) {
  try {
    const user = await authService.signup(req.body);

    return res.status(201).json({
      success: true,
      message: "Account created. Please log in.",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

// ==================== Login ====================

async function login(req, res, next) {
  try {
    const { token, user } = await authService.login(req.body);

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

// ==================== Get Current User ====================

function getMe(req, res) {
  const user = req.user;

  return res.status(200).json({
    success: true,
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    },
  });
}

// ==================== Disconnect Session Sockets ====================

const disconnectSessionSockets = (sessionId) => {
  try {
    // 1. Get socket server instance
    const io = getIO();

    // 2. Generate session-specific room
    const sessionRoom = getSessionRoom(sessionId);

    try {
      // 3. Notify all sockets belonging to current session
      io.to(sessionRoom).emit("session:revoked");
    } finally {
      // 4. Disconnect all sockets belonging to current session
      io.in(sessionRoom).disconnectSockets(true);
    }
  } catch (error) {
    console.error("Failed to disconnect session sockets:", error.message);
  }
};

// ==================== Logout ====================

async function logout(req, res, next) {
  try {
    // 1. Extract JWT from cookie
    const token = req.cookies?.token;

    // 2. Revoke current login session in MongoDB
    const session = await revokeSession(token);

    // 3. Disconnect current session's sockets
    if (session) {
      disconnectSessionSockets(session.sessionId);
    }

    // 4. Clear authentication cookie
    res.clearCookie("token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    // 5. Return response
    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    next(error);
  }
}

// ==================== Exports ====================

module.exports = {
  signup,
  login,
  getMe,
  logout,
};
